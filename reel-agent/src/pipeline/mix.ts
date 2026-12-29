import {spawnSync} from 'node:child_process';
import {existsSync, mkdtempSync, readFileSync, readdirSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {gainExpr, type Shape} from './musicshape';
import {probeDuration, run} from './util';

const MUSIC_TYPES = ['.mp3', '.m4a', '.wav', '.aac', '.flac', '.ogg'];

/** The music tracks in a folder, in name order. */
export function musicTracks(dir: string) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((n) => MUSIC_TYPES.includes(path.extname(n).toLowerCase())).sort().map((n) => path.join(dir, n));
}

/**
 * The kinds of music a story can have. Each track in a music folder is tagged with one or more of these in its moods.json.
 * caper is heist funk, for a scam or a scheme; mischief is plucked strings over a beat, for a funny blunder; stakes is
 * a piano over a hard beat, for big money and a decision that cost a company; dark is a bare, heavy beat, for a story
 * told as one in which people were hurt.
 */
export const MOODS = ['caper', 'mischief', 'stakes', 'dark'] as const;
export type Mood = (typeof MOODS)[number];
/** The moods to settle for, nearest first, when no track has the one asked for. */
const NEAREST: Record<Mood, Mood[]> = {
  caper: ['stakes', 'mischief', 'dark'],
  mischief: ['caper', 'stakes', 'dark'],
  stakes: ['caper', 'dark', 'mischief'],
  dark: ['stakes', 'caper', 'mischief'],
};

/** The moods of each track in a folder, by file name, from its moods.json. A track not listed there has none. */
export function trackMoods(dir: string): Record<string, Mood[]> {
  const file = path.join(dir, 'moods.json');
  if (!existsSync(file)) return {};
  const raw = JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>;
  return Object.fromEntries(Object.entries(raw).map(([name, moods]) => [name, (Array.isArray(moods) ? moods : []).filter((m): m is Mood => MOODS.includes(m))]));
}

/**
 * One track for a run. The same run name always gets the same track, so a re-edit does not change the music.
 * With a mood, the track comes from those tagged with it, or with the nearest mood that has any; `mood` in the result is
 * the one it was picked for, and is missing when no track fits at all and any track was taken. With a length, tracks
 * that last the whole video are preferred, so the music does not start again before the end. `keep` is the track this run
 * had before, by file name, which it keeps while that track still fits; `recent` are the tracks of the videos made just
 * before, which are passed over while another fits, so videos in a row do not sound the same.
 */
export function pickMusic(dir: string, runName: string, want: {mood?: Mood; durationSec?: number; lengthOf?: (file: string) => number; keep?: string; recent?: string[]} = {}): {file: string; mood?: Mood} | null {
  let pool = musicTracks(dir);
  if (pool.length === 0) return null;
  let mood: Mood | undefined;
  if (want.mood) {
    const tags = trackMoods(dir);
    for (const m of [want.mood, ...NEAREST[want.mood]]) {
      const tagged = pool.filter((t) => tags[path.basename(t)]?.includes(m));
      if (tagged.length === 0) continue;
      pool = tagged;
      mood = m;
      break;
    }
  }
  if (want.durationSec) {
    const lengthOf = want.lengthOf ?? probeDuration;
    const whole = pool.filter((t) => lengthOf(t) >= want.durationSec!);
    if (whole.length) pool = whole;
  }
  const kept = want.keep && pool.find((t) => path.basename(t) === want.keep);
  if (kept) return {file: kept, mood};
  // The most recent track is the first to be passed over, then the one before, for as long as something is left.
  for (const name of want.recent ?? []) if (pool.length > 1) pool = pool.filter((t) => path.basename(t) !== name);
  let h = 0;
  for (const c of runName) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return {file: pool[h % pool.length], mood};
}

/** Peak and average level of a file's audio, in dBFS: of all of it, or of the stretch that starts at `from` and lasts `len`, in seconds. */
function levels(file: string, from?: number, len?: number) {
  const r = spawnSync('ffmpeg', ['-hide_banner', ...(from != null ? ['-ss', from.toFixed(3)] : []), ...(len != null ? ['-t', len.toFixed(3)] : []), '-i', file, '-vn', '-af', 'volumedetect', '-f', 'null', '-'], {encoding: 'utf8'});
  const peak = /max_volume: (-?[\d.]+) dB/.exec(r.stderr ?? ''), mean = /mean_volume: (-?[\d.]+) dB/.exec(r.stderr ?? '');
  if (!peak || !mean) throw new Error(`Could not measure the audio level of ${file}`);
  return {peak: Number(peak[1]), mean: Number(mean[1])};
}

/** The most a track is slowed to last a video longer than it is: the video may be this many times the track's length. */
const SLOWEST = 1.125;

/** How long a track's last note is left to die away before the video ends, in seconds. */
const RING = 1.5;

/**
 * Where a track's own ending is. `ends` says whether the music comes to a stop: it has died away by the end of the file,
 * where a loop is cut off at full level. `at` is where the video should end against it, in seconds: a little after its
 * last full-level moment, so the last note rings and the long fade or silence after it is left off.
 */
export function trackEnding(file: string): {at: number; ends: boolean} {
  const length = probeDuration(file), span = Math.min(20, length), WIN = 800;
  // The last stretch as plain samples, 8000 a second, measured a tenth of a second at a time.
  const r = spawnSync('ffmpeg', ['-v', 'error', '-sseof', `-${span}`, '-i', file, '-vn', '-ac', '1', '-ar', '8000', '-f', 's16le', '-'], {maxBuffer: 1 << 24});
  const pcm = r.stdout as Buffer | null, n = pcm ? Math.floor(pcm.length / 2 / WIN) : 0;
  const full = levels(file).mean - 12;
  let last = -1;
  for (let k = 0; k < n; k++) {
    let sum = 0;
    for (let i = 0; i < WIN; i++) sum += (pcm!.readInt16LE((k * WIN + i) * 2) / 32768) ** 2;
    if (10 * Math.log10(sum / WIN + 1e-12) >= full) last = k;
  }
  if (last < 0) return {at: length, ends: false};
  const lastFull = Math.min(length, length - (n - 1 - last) * 0.1);
  return {at: Math.min(length, lastFull + RING), ends: length - lastFull >= 0.3};
}

/** How loud a finished video is, in LUFS: about what Instagram, YouTube and Facebook play at, so a reel is as loud as the ones around it. */
export const TARGET_LUFS = -14;
/** Where the voice is brought to before it is evened out, in LUFS. The compressor's threshold is set against this. */
const VOICE_LUFS = -20;
/** The highest a sample may reach: 1.5 dB under full, which leaves room for what encoding adds. */
const CEILING = 0.84;
/**
 * How far a take's loudest speech stands above its loudness as recorded, in dB: 18 to 24 in the takes measured, and
 * a single hard consonant decides it. Effects are set against the voice's loudness plus this, not against that one
 * peak, so they sit the same in every take, and where they sat before the voice was evened out.
 */
const SPEECH_PEAK = 20;

/** How loud a file's audio is over its whole length, in LUFS. Null when it is silent. */
export function loudness(file: string): number | null {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-i', file, '-vn', '-af', 'loudnorm=print_format=json', '-f', 'null', '-'], {encoding: 'utf8', maxBuffer: 1 << 26});
  const m = /"input_i"\s*:\s*"(-?[\d.]+)"/.exec(r.stderr ?? '');
  // loudnorm reports silence as -inf, and anything under -70 is measured as nothing.
  return m && Number(m[1]) > -69 ? Number(m[1]) : null;
}

/**
 * Mix effects and music under the voice, and bring the whole to the loudness platforms play at. The picture is copied untouched.
 * The voice is cleaned first: rumble under 80 Hz is taken off, it is brought to one level however quietly it was recorded,
 * and its loud syllables are pulled towards its quiet ones. Effects and music are then set against that voice, so the balance
 * is the same for a quiet take and a loud one. The music fades in and dips further while someone is speaking. A track with
 * an ending of its own that lasts the whole video is laid so that it ends as the video does; any other starts at its
 * start, loops if it is shorter than the video, and fades out.
 * @param sfx.level how far the loudest effect sits below the loudest speech of an ordinary take, in dB
 * @param music.level how far the music's average sits below the voice's average, in dB, before it dips for speech
 * @param music.shape how that level changes over the video
 */
export function mixSound(opts: {video: string; output: string; durationSec: number; sfx?: {wav: string; level: number}; music?: {file: string; level: number; shape?: Shape}}) {
  const dur = opts.durationSec;
  const stereo = 'aformat=sample_rates=48000:channel_layouts=stereo';
  const tmp = mkdtempSync(path.join(tmpdir(), 'rex-mix-'));
  try {
    const voiceWav = path.join(tmp, 'voice.wav'), mixWav = path.join(tmp, 'mix.wav');
    const recorded = loudness(opts.video);
    const lift = recorded == null ? 0 : VOICE_LUFS - recorded;
    // Threshold 0.126 is -18 dB, a little over the voice's level: the loud syllables come down and ordinary speech is left alone.
    run('ffmpeg', ['-v', 'error', '-y', '-i', opts.video, '-vn', '-af', `${stereo},highpass=f=80,volume=${lift.toFixed(1)}dB,acompressor=threshold=0.126:ratio=2.5:attack=8:release=160:knee=6,alimiter=limit=0.7:level=disabled`, '-c:a', 'pcm_f32le', voiceWav]);
    const voice = levels(voiceWav), voiceLufs = loudness(voiceWav) ?? VOICE_LUFS;
    const inputs = ['-i', voiceWav], graph: string[] = [], mixed = ['[voice]'];
    graph.push(opts.music ? `[0:a]${stereo},asplit=2[voice][key]` : `[0:a]${stereo}[voice]`);
    let n = 1, sfxDb: number | undefined, musicDb: number | undefined, endsOnTrack = false, slowed = 1;
    if (opts.sfx) {
      sfxDb = voiceLufs + SPEECH_PEAK - opts.sfx.level;
      inputs.push('-i', opts.sfx.wav);
      graph.push(`[${n++}:a]${stereo},volume=${sfxDb.toFixed(1)}dB[fx]`);
      mixed.push('[fx]');
    }
    if (opts.music) {
      const ending = trackEnding(opts.music.file);
      // A track a little shorter than the video is slowed to last it, by an eighth at most: its beat is a touch slower,
      // and it still plays once through and ends on its own last note. One shorter than that is looped.
      slowed = ending.ends && ending.at < dur && dur / ending.at <= SLOWEST ? ending.at / dur : 1;
      endsOnTrack = ending.ends && ending.at / slowed >= dur - 0.01;
      const from = endsOnTrack ? Math.max(0, ending.at - dur * slowed) : 0;
      // The level is set from the stretch of the track that is heard, which can be quieter or louder than the whole.
      musicDb = voice.mean - opts.music.level - levels(opts.music.file, from, dur * slowed).mean;
      // The track's last note lands where the video ends, so a longer track is entered part of the way in.
      if (endsOnTrack) inputs.push('-ss', from.toFixed(3), '-i', opts.music.file);
      else inputs.push('-stream_loop', '-1', '-i', opts.music.file);
      const shape = opts.music.shape?.length ? `,volume=volume='${gainExpr(opts.music.shape)}':eval=frame` : '';
      // A track on its own ending needs no fade, only its ringing closed off cleanly.
      const fadeOut = endsOnTrack ? 0.3 : Math.min(2, dur / 4);
      const out = `,afade=t=out:st=${(dur - fadeOut).toFixed(3)}:d=${fadeOut.toFixed(3)}`;
      graph.push(`[${n++}:a]${stereo}${slowed < 1 ? `,atempo=${slowed.toFixed(4)}` : ''},atrim=0:${dur.toFixed(3)},asetpts=PTS-STARTPTS,volume=${musicDb.toFixed(1)}dB${shape},afade=t=in:d=0.4${out}[bed]`);
      // The threshold is the voice's own level: the music dips for speech and comes back in the gaps.
      graph.push(`[bed][key]sidechaincompress=threshold=${(10 ** (voiceLufs / 20)).toFixed(3)}:ratio=2.5:attack=15:release=450[music]`);
      mixed.push('[music]');
    }
    graph.push(mixed.length > 1 ? `${mixed.join('')}amix=inputs=${mixed.length}:duration=first:normalize=0[a]` : '[voice]anull[a]');
    run('ffmpeg', ['-v', 'error', '-y', ...inputs, '-filter_complex', graph.join(';'), '-map', '[a]', '-c:a', 'pcm_f32le', mixWav]);

    // The whole mix is raised to the target and its peaks held under the ceiling. Holding them takes a little
    // loudness back, so what comes out is measured, and made up once if it fell short.
    const mixed0 = loudness(mixWav);
    const finish = (gain: number) =>
      run('ffmpeg', ['-v', 'error', '-y', '-i', opts.video, '-i', mixWav, '-map', '0:v', '-map', '1:a', '-af', `volume=${gain.toFixed(1)}dB,alimiter=limit=${CEILING}:level=disabled:attack=5:release=60`, '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', opts.output]);
    let gain = mixed0 == null ? 0 : TARGET_LUFS - mixed0;
    finish(gain);
    let lufs = loudness(opts.output);
    if (lufs != null && TARGET_LUFS - lufs > 0.7) {
      gain += Math.min(4, TARGET_LUFS - lufs);
      finish(gain);
      lufs = loudness(opts.output);
    }
    return {sfxDb, musicDb, lufs, recorded, endsOnTrack, slowed};
  } finally {
    rmSync(tmp, {recursive: true, force: true});
  }
}
