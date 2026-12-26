import {run} from './util';

/** Stills at the given times (seconds), tiled into a contact sheet for the review step. */
export function contactSheet(video: string, output: string, at: number[]) {
  const times = at.map((t) => t.toFixed(3));
  const cols = Math.min(6, times.length);
  const rows = Math.ceil(times.length / cols);
  const inputs = times.flatMap((t) => ['-ss', t, '-i', video]);
  const scaled = times.map((_, i) => `[${i}:v]trim=end_frame=1,scale=360:640[s${i}]`).join(';');
  const layout = times.map((_, i) => `${(i % cols) * 360}_${Math.floor(i / cols) * 640}`).join('|');
  const filter = `${scaled};${times.map((_, i) => `[s${i}]`).join('')}xstack=inputs=${times.length}:layout=${layout}:fill=black[o]`;
  if (times.length === 1) {
    run('ffmpeg', ['-v', 'error', '-y', '-ss', times[0], '-i', video, '-frames:v', '1', '-vf', 'scale=360:640', output]);
    return;
  }
  void rows;
  run('ffmpeg', ['-v', 'error', '-y', ...inputs, '-filter_complex', filter, '-map', '[o]', '-frames:v', '1', output]);
}
