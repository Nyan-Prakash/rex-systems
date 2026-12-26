import {spawnSync} from 'node:child_process';
import {existsSync, readdirSync} from 'node:fs';
import path from 'node:path';
import {run} from './util';

const MUSIC_TYPES = ['.mp3', '.m4a', '.wav', '.aac', '.flac', '.ogg'];

/** The music tracks in a folder, in name order. */
export function musicTracks(dir: string) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((n) => MUSIC_TYPES.includes(path.extname(n).toLowerCase())).sort().map((n) => path.join(dir, n));
}

/** One track for a run. The same run name always gets the same track, so a re-edit does not change the music. */
export function pickMusic(dir: string, runName: string) {
  const tracks = musicTracks(dir);
  if (tracks.length === 0) return null;
  let h = 0;
  for (const c of runName) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return tracks[h % tracks.length];
}

/** Peak and average level of a file's audio, in dBFS. */
function levels(file: string) {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-i', file, '-vn', '-af', 'volumedetect', '-f', 'null', '-'], {encoding: 'utf8'});
  const peak = /max_volume: (-?[\d.]+) dB/.exec(r.stderr ?? ''), mean = /mean_volume: (-?[\d.]+) dB/.exec(r.stderr ?? '');
  if (!peak || !mean) throw new Error(`Could not measure the audio level of ${file}`);
  return {peak: Number(peak[1]), mean: Number(mean[1])};
}

/**
 * Mix effects and music under the voice. The picture is copied untouched.
 * Both are set relative to the voice's own level, so a quiet take gets a quiet mix.
 * The music loops if it is shorter than the video, fades in and out, and dips
 * further while someone is speaking.
 * @param sfx.level how far the loudest effect sits below the loudest speech, in dB
 * @param music.level how far the music's average sits below the voice's average, in dB, before it dips for speech
 */
export function mixSound(opts: {video: string; output: string; durationSec: number; sfx?: {wav: string; level: number}; music?: {file: string; level: number}}) {
  const voice = levels(opts.video), dur = opts.durationSec;
  const stereo = 'aformat=sample_rates=48000:channel_layouts=stereo';
  const inputs = ['-i', opts.video], graph: string[] = [], mixed = ['[voice]'];
  graph.push(opts.music ? `[0:a]${stereo},asplit=2[voice][key]` : `[0:a]${stereo}[voice]`);
  let n = 1, sfxDb: number | undefined, musicDb: number | undefined;
  if (opts.sfx) {
    sfxDb = voice.peak - opts.sfx.level;
    inputs.push('-i', opts.sfx.wav);
    graph.push(`[${n++}:a]${stereo},volume=${sfxDb.toFixed(1)}dB[fx]`);
    mixed.push('[fx]');
  }
  if (opts.music) {
    musicDb = voice.mean - opts.music.level - levels(opts.music.file).mean;
    inputs.push('-stream_loop', '-1', '-i', opts.music.file);
    const fadeOut = Math.min(2, dur / 4);
    graph.push(`[${n++}:a]${stereo},atrim=0:${dur.toFixed(3)},volume=${musicDb.toFixed(1)}dB,afade=t=in:d=0.4,afade=t=out:st=${(dur - fadeOut).toFixed(3)}:d=${fadeOut.toFixed(3)}[bed]`);
    graph.push('[bed][key]sidechaincompress=threshold=0.03:ratio=2.5:attack=15:release=450[music]');
    mixed.push('[music]');
  }
  graph.push(`${mixed.join('')}amix=inputs=${mixed.length}:duration=first:normalize=0,alimiter=limit=0.97[a]`);
  run('ffmpeg', ['-v', 'error', '-y', ...inputs, '-filter_complex', graph.join(';'), '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', opts.output]);
  return {sfxDb, musicDb};
}
