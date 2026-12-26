import {spawn} from 'node:child_process';
import {existsSync, rmSync} from 'node:fs';
import path from 'node:path';
import type {Word} from '../types';
import {checkFilm, madeDir, madeFile, madeName, register} from './filmcheck';

// Stage a film for one take: Claude, working in this project the way a person would, writes the
// film, renders frames of it, looks at them and fixes what is wrong. It can read the project,
// write only in src/films/made, and run only the frames tool.

const root = path.join(madeDir, '..', '..', '..');

function brief(run: string, words: Word[], durationSec: number) {
  const lines: string[] = [];
  let line: string[] = [];
  words.forEach((w, i) => {
    line.push(`${(w.startMs / 1000).toFixed(2)} ${w.text}`);
    if (/[.!?]$/.test(w.text) || line.length >= 9 || i === words.length - 1) {
      lines.push(line.join(' | '));
      line = [];
    }
  });
  const film = madeName(run);
  const file = path.relative(root, madeFile(run));
  return `You are staging the film for one reel: a ${durationSec.toFixed(1)} second cartoon in the Mid-century style from Lemo-Opuscar, timed to one take's words.

Read these first, in full:
- src/films/GUIDE.md: how a film is written and what makes one good
- src/films/brex.ts: a finished film, the model to follow for structure and quality
- src/toon/kit.ts: the props and helpers you draw with

Then write the film to ${file}. It must tell this take's story with characters and pictures, scene by scene, each scene starting on the first word of its line. Take the word times below as given.

Then check it, and keep going until it is right:
1. Run: npx tsx src/pipeline/frames.ts ${run} --film ${film} --at <times> --cols 6
   Give it two or three times per scene, at most 12 times a run: one early in the scene, one near its end. It prints an error if the film fails anywhere, and otherwise writes runs/${run}/frames.png.
2. Read runs/${run}/frames.png and look at every frame against the checking list in the guide.
3. Fix what is wrong in ${file} and render those scenes again.
Cover every scene at least once. Stop when a full pass shows nothing to fix, or after five rounds of fixes.

You may write only ${file}. Do not change any other file. When you are done, reply with one line: the number of scenes and the number of rounds of fixes.

The take, as "seconds word", one line per sentence:
${lines.join('\n')}
`;
}

export type Staged = {ok: true; film: string; note: string} | {ok: false; reason: string};

/** Have Claude stage the film for a run. Resolves once the film has passed its check, or with why there is none. */
export async function stageFilm(opts: {run: string; words: Word[]; durationSec: number; log: (line: string) => void; timeoutMs?: number}): Promise<Staged> {
  const {run, words, durationSec, log} = opts;
  const file = madeFile(run);
  rmSync(file, {force: true});
  register(run, false);
  const args = [
    '-p',
    '--output-format', 'stream-json',
    '--verbose',
    '--permission-mode', 'dontAsk',
    '--allowedTools', 'Read', 'Glob', 'Grep', `Edit(/${path.relative(root, madeDir)}/**)`, `Write(/${path.relative(root, madeDir)}/**)`, 'Bash(npx tsx src/pipeline/frames.ts:*)',
  ];
  if (process.env.REX_FILM_MODEL) args.push('--model', process.env.REX_FILM_MODEL);
  const child = spawn('claude', args, {cwd: root, stdio: ['pipe', 'pipe', 'pipe']});
  child.stdin.end(brief(run, words, durationSec));
  let rounds = 0;
  let wrote = false;
  let reply = '';
  let err = '';
  let buffer = '';
  const said = new Set<string>();
  const once = (line: string) => {
    if (said.has(line)) return;
    said.add(line);
    log(line);
  };
  child.stdout.on('data', (chunk: Buffer) => {
    buffer += chunk.toString();
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const l of lines) {
      let m: any;
      try {
        m = JSON.parse(l);
      } catch {
        continue;
      }
      if (m.type === 'result') reply = String(m.result ?? '');
      for (const part of m.type === 'assistant' ? m.message?.content ?? [] : []) {
        if (part.type !== 'tool_use') continue;
        const target = String(part.input?.file_path ?? part.input?.command ?? '');
        if (part.name === 'Read' && !wrote && !target.endsWith('.png')) once('reading the guide and the model film');
        else if (part.name === 'Write') {
          wrote = true;
          log('writing the film');
        } else if (part.name === 'Bash' && target.includes('frames.ts')) log(`rendering frames to look at (pass ${++rounds})`);
        else if (part.name === 'Edit') once(`fixing the staging after pass ${rounds}`);
      }
    }
  });
  child.stderr.on('data', (c: Buffer) => (err = (err + c.toString()).slice(-2000)));
  const timeout = setTimeout(() => child.kill('SIGTERM'), opts.timeoutMs ?? 40 * 60_000);
  const code: number | null = await new Promise((resolve) => {
    child.on('close', resolve);
    child.on('error', () => resolve(-1));
  });
  clearTimeout(timeout);
  rmSync(path.join(root, 'runs', run, 'frames.png'), {force: true});
  // Whatever happened to the writer, a film that passes its check is a film.
  if (!existsSync(file)) return {ok: false, reason: code === 0 ? 'Claude wrote no film' : `Claude stopped before writing a film (${/not logged in/i.test(reply + err) ? 'the claude CLI is not logged in' : err.trim().split('\n').pop() || `code ${code}`})`};
  const check = await checkFilm(file, durationSec);
  if (!check.ok) {
    register(run, false);
    return {ok: false, reason: `the film Claude wrote does not run: ${check.error}`};
  }
  register(run, true);
  return {ok: true, film: madeName(run), note: `${check.faces.length} speaker moments, ${check.sfx.length} sounds, ${rounds} ${rounds === 1 ? 'pass' : 'passes'} of frames looked at${code === 0 ? '' : ' (stopped early)'}`};
}
