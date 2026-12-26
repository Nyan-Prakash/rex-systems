import {spawnSync} from 'node:child_process';

export function run(cmd: string, args: string[], input?: string): string {
  const r = spawnSync(cmd, args, {input, encoding: 'utf8', maxBuffer: 1 << 28});
  if (r.status !== 0) {
    throw new Error(`${cmd} failed (${r.status}): ${(r.stderr || '').slice(-2000)}`);
  }
  return r.stdout;
}

export function probeDuration(file: string): number {
  return parseFloat(
    run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]),
  );
}

export const log = (step: string, msg: string) => console.log(`[${step}] ${msg}`);
