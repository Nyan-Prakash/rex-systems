import path from 'node:path';
import {
  downloadWhisperModel,
  installWhisperCpp,
  toCaptions,
  transcribe,
} from '@remotion/install-whisper-cpp';
import type {Word} from '../types';
import {log, run} from './util';

const WHISPER_VERSION = '1.5.5';
/**
 * Whisper tidies speech by default and drops false starts, which would leave
 * them in the audio. A disfluent prompt makes it transcribe them verbatim.
 */
const VERBATIM_PROMPT = 'Umm, so, like\u2014 I was, I was going to say, uh, the the thing is\u2014 okay. Ten, uh, 10 years\u2014 wait, let me start again.';

/** Step 1. Word-level timestamps for the whole take, using whisper.cpp locally. */
export async function transcribeWords(opts: {
  input: string;
  wavOut: string;
  cacheDir: string;
  model: string;
}): Promise<Word[]> {
  run('ffmpeg', ['-v', 'error', '-y', '-i', opts.input, '-vn', '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', opts.wavOut]);

  const whisperPath = path.join(opts.cacheDir, 'whisper.cpp');
  await installWhisperCpp({to: whisperPath, version: WHISPER_VERSION, printOutput: false});
  await downloadWhisperModel({model: opts.model as 'base.en', folder: whisperPath, printOutput: false});

  log('transcribe', `running whisper (${opts.model})`);
  const verbatim = await whisperWords(opts, whisperPath, ['--prompt', VERBATIM_PROMPT]);
  const loop = findLoop(verbatim);
  if (!loop) return verbatim;

  // The verbatim prompt can tip whisper into repeating one phrase over the real
  // speech. The cut would read that as retakes and delete it, so run again with
  // no prompt and no carried-over context, which cannot feed a loop.
  log('transcribe', `whisper looped on "${loop.phrase}" x${loop.times}; running again without the prompt`);
  const plain = await whisperWords(opts, whisperPath, ['--max-context', '0']);
  const still = findLoop(plain);
  if (still) throw new Error(`whisper keeps repeating "${still.phrase}" (${still.times} times); the transcript cannot be trusted`);
  return plain;
}

/**
 * A phrase of four or more words said four or more times back to back. People
 * retake a line twice or three times; whisper stuck in a loop goes on far longer.
 */
export function findLoop(words: Word[]): {phrase: string; times: number} | null {
  const t = words.map((w) => w.text.toLowerCase().replace(/[^a-z0-9']/g, ''));
  for (let len = 4; len <= 16; len++) {
    for (let i = 0; i + len * 4 <= t.length; i++) {
      let times = 1;
      while (i + (times + 1) * len <= t.length && t.slice(i, i + len).every((x, k) => x === t[i + times * len + k])) times++;
      if (times >= 4) return {phrase: words.slice(i, i + len).map((w) => w.text).join(' '), times};
    }
  }
  return null;
}

async function whisperWords(
  opts: {wavOut: string; model: string},
  whisperPath: string,
  additionalArgs: string[],
): Promise<Word[]> {
  const whisperCppOutput = await transcribe({
    model: opts.model as 'base.en',
    whisperPath,
    whisperCppVersion: WHISPER_VERSION,
    inputPath: opts.wavOut,
    tokenLevelTimestamps: true,
    splitOnWord: true,
    printOutput: false,
    additionalArgs,
  });
  const {captions} = toCaptions({whisperCppOutput});

  // Whisper's own start/end times drift across pauses. Its DTW alignment gives
  // an accurate time for the end of each token, so words run from one to the next.
  const hasDtw = captions.filter((c) => c.timestampMs !== null).length > captions.length * 0.8;
  const words: Word[] = [];
  let lastEnd = 0;
  for (const c of captions) {
    const text = c.text;
    if (!text.trim() || /^\s*\[.*\]\s*$/.test(text)) continue;
    const endMs = hasDtw && c.timestampMs !== null ? Math.max(c.timestampMs, lastEnd + 40) : c.endMs;
    const startMs = hasDtw ? lastEnd : c.startMs;
    lastEnd = endMs;
    const prev = words[words.length - 1];
    if (prev && /^[-\u2014\s]+$/.test(text)) {
      prev.text += '\u2014';
    } else if (prev && !text.startsWith(' ')) {
      // A token with no leading space continues the previous word.
      prev.text += text.trim();
      prev.endMs = endMs;
    } else {
      words.push({text: text.trim(), startMs, endMs});
    }
  }

  // "bank--10" is a restart: split it so the clean cut can see both sides.
  const split = words.flatMap((w) => {
    const parts = w.text.split(/-{2,}|\u2014/).filter(Boolean);
    if (parts.length < 2) return [w];
    const total = parts.reduce((n, p) => n + p.length, 0);
    let at = w.startMs;
    return parts.map((p, i) => {
      const startMs = at;
      at += ((w.endMs - w.startMs) * p.length) / total;
      return {text: i < parts.length - 1 ? p + '\u2014' : p, startMs: Math.round(startMs), endMs: Math.round(at)};
    });
  });
  return split.filter((w) => w.endMs > w.startMs);
}
