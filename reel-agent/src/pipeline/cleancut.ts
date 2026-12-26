import {spawnSync} from 'node:child_process';
import type {Settings} from '../config';
import {maxGapMs} from '../config';
import type {Word} from '../types';
import {run} from './util';

const FILLERS = new Set(['um', 'uh', 'uhm', 'umm', 'er', 'erm', 'ah', 'hmm', 'mm']);
const NUMBERS: Record<string, string> = {one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10'};
const norm = (s: string) => {
  const t = s.toLowerCase().replace(/[^a-z0-9']/g, '');
  return NUMBERS[t] ?? t;
};

export type Segment = {startMs: number; endMs: number};
export type CutResult = {
  segments: Segment[];
  words: Word[];
  durationMs: number;
  removed: {fillers: number; retakeWords: number; silenceMs: number};
};

/**
 * Whisper's word times run back to back with no gaps, so pauses have to come
 * from the audio itself. The threshold is set relative to the loudest speech.
 */
export function detectSilences(wav: string): Segment[] {
  const vol = spawnSync('ffmpeg', ['-hide_banner', '-i', wav, '-af', 'volumedetect', '-f', 'null', '-'], {encoding: 'utf8'}).stderr;
  const max = parseFloat(/max_volume: (-?[\d.]+)/.exec(vol)?.[1] ?? '-10');
  const noise = Math.round(max - 28);
  const out = spawnSync('ffmpeg', ['-hide_banner', '-i', wav, '-af', `silencedetect=noise=${noise}dB:d=0.15`, '-f', 'null', '-'], {encoding: 'utf8'}).stderr;
  const starts = [...out.matchAll(/silence_start: (-?[\d.]+)/g)].map((m) => Math.max(0, parseFloat(m[1]) * 1000));
  const ends = [...out.matchAll(/silence_end: (-?[\d.]+)/g)].map((m) => parseFloat(m[1]) * 1000);
  // A click or a breath a few milliseconds long splits one pause into two, and each half would keep its own air.
  const out2: Segment[] = [];
  for (const s of starts.map((startMs, i) => ({startMs, endMs: ends[i] ?? Infinity}))) {
    const last = out2[out2.length - 1];
    if (last && s.startMs - last.endMs < 60) last.endMs = s.endMs;
    else out2.push(s);
  }
  return out2;
}

/** Without audio (tests), treat gaps between word times as the silences. */
function silencesFromWords(words: Word[], sourceMs: number): Segment[] {
  const out: Segment[] = [];
  let at = 0;
  for (const w of words) {
    if (w.startMs - at > 150) out.push({startMs: at, endMs: w.startMs});
    at = w.endMs;
  }
  if (sourceMs - at > 150) out.push({startMs: at, endMs: sourceMs});
  return out;
}

const DASH = /(\u2014|--)$/;
const endsSentence = (w?: Word) => !w || /[.!?]$/.test(w.text);

/**
 * Failed takes, as word ranges to drop. The last take of a line is kept.
 *
 * 1. Whisper marks an abandoned phrase with a dash: "So the\u2014 so the founders".
 *    If the words after the dash repeat words shortly before it, drop the first
 *    attempt, back to the start of its sentence when that is close.
 * 2. A dash with nothing repeated close by: the line may have been abandoned a long way in
 *    and started over. If the words after the dash open the same way as the sentence the
 *    dash is in, that whole attempt goes.
 * 3. Three words said again within the next few words, with or without a dash. Two
 *    sentences that open with the same three words may be further apart.
 */
function findRestarts(words: Word[]): {from: number; to: number}[] {
  const n = words.map((w) => norm(w.text));
  const gone = new Set<number>();
  const add = (from: number, to: number) => {
    for (let k = from; k < to; k++) gone.add(k);
  };
  const sentenceStart = (i: number) => endsSentence(words[i - 1]);
  /** A place a take can begin: a new sentence, or the words after a dash. */
  const takeStart = (i: number) => sentenceStart(i) || DASH.test(words[i - 1].text);
  /** How many words in a row the stretches at a and b share, up to four. */
  const same = (a: number, b: number) => {
    let p = 0;
    while (p < 4 && a + p < b && b + p < words.length && n[a + p] && n[a + p] === n[b + p]) p++;
    return p;
  };

  /** The second try at a line often drops or adds a word: "And then right before" / "and right before". */
  const alike = (a: number, b: number) => {
    const m = Math.min(6, b - a);
    if (m < 4) return false;
    const x = n.slice(a, a + m), y = n.slice(b, b + m + 1);
    let prev = new Array(y.length + 1).fill(0);
    for (const t of x) {
      const row = [0];
      for (let c = 1; c <= y.length; c++) row.push(t && t === y[c - 1] ? prev[c - 1] + 1 : Math.max(prev[c], row[c - 1]));
      prev = row;
    }
    return prev[y.length] >= m - 1;
  };

  const NEAR = 10;
  const FAR = 30;
  for (let k = 0; k + 1 < words.length; k++) {
    if (!DASH.test(words[k].text)) continue;
    const j = k + 1;
    let done = false;
    for (let i = Math.max(0, k - NEAR); i <= k && !done; i++) {
      if (gone.has(i) || !n[i] || n[i] !== n[j]) continue;
      if (i < k && n[i + 1] !== n[j + 1]) continue;
      let from = i;
      for (let back = 1; back <= 3 && i - back >= 0 && !gone.has(i - back); back++) {
        if (endsSentence(words[i - back - 1])) {
          from = i - back;
          break;
        }
        if (endsSentence(words[i - back])) break;
      }
      if (endsSentence(words[i - 1])) from = i;
      add(from, j);
      done = true;
    }
    if (done) continue;

    // The attempt this dash ends: look back over the places it could have begun, furthest first.
    const begins: number[] = [];
    for (let i = k; i >= Math.max(0, k - FAR) && begins.length < 3; i--) if (takeStart(i)) begins.push(i);
    let caught = false;
    for (const s of begins.reverse()) {
      const p = same(s, j);
      // One shared word is only enough for a few words given up on: a dash can also be a plain aside.
      if (p >= 2 || (p === 1 && s === begins[begins.length - 1] && j - s <= 4) || (p === 1 && alike(s, j))) {
        add(s, j);
        caught = true;
        break;
      }
    }
    // A few words given up on before a new sentence: "Extremely spic\u2014 The drilling found".
    const s = begins[begins.length - 1];
    if (!caught && s !== undefined && sentenceStart(s) && j - s <= 3 && /^[A-Z]/.test(words[j].text) && !/^I\b/.test(words[j].text)) add(s, j);
  }

  const WINDOW = 14;
  for (let i = 0; i + 2 < words.length; i++) {
    if (gone.has(i)) continue;
    const reach = sentenceStart(i) ? FAR : WINDOW;
    for (let j = Math.min(i + reach, words.length - 3); j >= i + 2; j--) {
      if (j - i > WINDOW && !sentenceStart(j)) continue;
      if (n[i] && !gone.has(j) && n[i] === n[j] && n[i + 1] === n[j + 1] && n[i + 2] === n[j + 2]) {
        add(i, j);
        i = j - 1;
        break;
      }
    }
  }

  // As ranges, so words two rules both caught are counted once.
  const out: {from: number; to: number}[] = [];
  for (let i = 0; i < words.length; i++) {
    if (!gone.has(i)) continue;
    const last = out[out.length - 1];
    if (last && last.to === i) last.to = i + 1;
    else out.push({from: i, to: i + 1});
  }
  return out;
}

/** Step 2a. Decide what to keep. Pure function, so it is easy to test. */
export function planCut(words: Word[], settings: Settings, sourceMs: number, detected?: Segment[]): CutResult {
  const frame = 1000 / settings.fps;
  const snap = (ms: number) => Math.round(ms / frame) * frame;
  const silences = (detected ?? silencesFromWords(words, sourceMs)).map((s) => ({startMs: s.startMs, endMs: Math.min(s.endMs, sourceMs)}));
  /** Move a cut point into a nearby pause, because word times are only approximate. */
  const intoPause = (t: number) => {
    const s = silences.find((x) => t >= x.startMs - 300 && t <= x.endMs + 300);
    return s ? Math.min(Math.max(t, s.startMs), s.endMs) : t;
  };

  // A word cannot start inside a pause: move its start to where the pause ends.
  words = words.map((w) => {
    const s = silences.find((x) => x.endMs > w.startMs && x.endMs < w.endMs - 40 && x.startMs < w.endMs);
    return s ? {...w, startMs: Math.round(s.endMs)} : w;
  });

  const remove: Segment[] = [];
  const dropped = new Set<number>();
  let fillers = 0;
  let retakeWords = 0;

  if (settings.removeFillers) {
    words.forEach((w, i) => {
      if (FILLERS.has(norm(w.text))) {
        dropped.add(i);
        fillers++;
        remove.push({startMs: w.startMs, endMs: w.endMs});
      }
    });
  }

  const spoken = words.map((w, i) => ({w, i})).filter((x) => !dropped.has(x.i));
  for (const r of findRestarts(spoken.map((x) => x.w))) {
    for (let k = r.from; k < r.to; k++) dropped.add(spoken[k].i);
    retakeWords += r.to - r.from;
    remove.push({startMs: intoPause(spoken[r.from].w.startMs), endMs: intoPause(spoken[r.to].w.startMs)});
  }

  // Shorten every pause to the tightness setting; trim the lead-in and tail.
  const gap = maxGapMs[settings.cutTightness];
  const edge = 80;
  for (const s of silences) {
    if (s.startMs <= 1) remove.push({startMs: 0, endMs: s.endMs - edge});
    else if (s.endMs >= sourceMs - 1) remove.push({startMs: s.startMs + edge, endMs: sourceMs});
    else if (s.endMs - s.startMs > gap) remove.push({startMs: s.startMs + gap / 2, endMs: s.endMs - gap / 2});
  }

  // Keep = the take minus everything removed.
  const cuts = remove
    .map((r) => ({startMs: snap(Math.max(0, r.startMs)), endMs: snap(Math.min(sourceMs, r.endMs))}))
    .filter((r) => r.endMs > r.startMs)
    .sort((a, b) => a.startMs - b.startMs);
  const segments: Segment[] = [];
  let at = 0;
  const end = Math.floor(sourceMs / frame) * frame;
  for (const c of cuts) {
    if (c.startMs - at >= frame * 3) segments.push({startMs: at, endMs: c.startMs});
    at = Math.max(at, c.endMs);
  }
  if (end - at >= frame * 3) segments.push({startMs: at, endMs: end});

  const mapTime = (t: number) => {
    let out = 0;
    for (const s of segments) {
      if (t <= s.startMs) break;
      out += Math.min(t, s.endMs) - s.startMs;
    }
    return out;
  };
  const durationMs = segments.reduce((n, s) => n + s.endMs - s.startMs, 0);
  const outWords: Word[] = [];
  words.forEach((w, i) => {
    if (dropped.has(i)) return;
    const startMs = Math.round(Math.min(mapTime(w.startMs), durationMs - 80));
    const endMs = Math.round(Math.max(mapTime(w.endMs), startMs + 80));
    outWords.push({text: w.text.replace(DASH, ''), startMs, endMs});
  });

  return {
    segments,
    words: outWords,
    durationMs,
    removed: {fillers, retakeWords, silenceMs: Math.round(sourceMs - durationMs)},
  };
}

/** Step 2b. Render the kept segments to one conformed 1080x1920 file. */
export function renderCut(input: string, output: string, cut: CutResult, settings: Settings) {
  const {width: W, height: H, fps} = settings;
  const n = cut.segments.length;
  const sec = (ms: number) => (ms / 1000).toFixed(5);
  const parts = [
    `[0:v]fps=${fps},scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},format=yuv420p,split=${n}${cut.segments.map((_, i) => `[vi${i}]`).join('')}`,
    `[0:a]asplit=${n}${cut.segments.map((_, i) => `[ai${i}]`).join('')}`,
  ];
  cut.segments.forEach((s, i) => {
    const d = (s.endMs - s.startMs) / 1000;
    // Half a millisecond early, so a frame sitting exactly on a boundary lands on one side only.
    parts.push(`[vi${i}]trim=start=${sec(s.startMs - 0.5)}:end=${sec(s.endMs - 0.5)},setpts=PTS-STARTPTS[v${i}]`);
    // Short fades stop the joins from clicking.
    parts.push(`[ai${i}]atrim=start=${sec(s.startMs)}:end=${sec(s.endMs)},asetpts=PTS-STARTPTS,afade=t=in:d=0.008,afade=t=out:st=${(d - 0.008).toFixed(5)}:d=0.008[a${i}]`);
  });
  parts.push(`${cut.segments.map((_, i) => `[v${i}][a${i}]`).join('')}concat=n=${n}:v=1:a=1[v][a]`);
  run('ffmpeg', [
    '-v', 'error', '-y', '-i', input, '-filter_complex', parts.join(';'), '-map', '[v]', '-map', '[a]',
    '-c:v', 'libx264', '-crf', '16', '-preset', 'fast', '-g', String(fps), '-c:a', 'aac', '-b:a', '192k',
    '-movflags', '+faststart', output,
  ]);
}
