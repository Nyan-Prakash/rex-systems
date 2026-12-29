/**
 * Puts the cloud scheduler on your Cloudflare account and connects this app to it. Run it with
 * `npm run scheduler:setup`, and again whenever the Instagram token changes: it is safe to repeat.
 */
import {spawnSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {existsSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url)), app = path.join(here, '..'), envFile = path.join(app, '.env');
const BUCKET = 'rex-scheduler';
const stop = (message) => {
  console.error(`\n${message}\n`);
  process.exit(1);
};
const wrangler = (args, opts = {}) => spawnSync(process.execPath, [path.join(here, 'node_modules/wrangler/bin/wrangler.js'), ...args], {cwd: here, encoding: 'utf8', stdio: 'inherit', ...opts});
const quiet = {stdio: ['ignore', 'pipe', 'pipe']};

if (existsSync(envFile)) process.loadEnvFile(envFile);
// The account the app posts from: the one from the Connect flow if there is one, else the token in .env.
const connected = path.join(app, '.secrets', 'instagram.json');
const token = existsSync(connected) ? JSON.parse(readFileSync(connected, 'utf8')).accessToken : process.env.INSTAGRAM_ACCESS_TOKEN?.trim();
if (!token) stop('There is no Instagram token yet. Put INSTAGRAM_ACCESS_TOKEN in .env first; the README has the steps.');

if (!existsSync(path.join(here, 'node_modules/wrangler'))) {
  console.log("Installing Cloudflare's command-line tool…");
  if (spawnSync('npm', ['ci'], {cwd: here, stdio: 'inherit'}).status) stop('It could not be installed.');
}

console.log('1. Signing in to Cloudflare');
if (wrangler(['whoami', '--json'], quiet).status && wrangler(['login']).status) stop('The Cloudflare sign-in did not finish. Run this again.');

console.log('2. Making the storage for waiting videos');
const made = wrangler(['r2', 'bucket', 'create', BUCKET, '--update-config=false'], quiet);
if (made.status && wrangler(['r2', 'bucket', 'info', BUCKET], quiet).status)
  stop(`Cloudflare did not make the storage. If R2 is not turned on yet, open https://dash.cloudflare.com, choose R2, finish its checkout, and run this again.\n\nWhat it said:\n${(made.stderr || made.stdout).trim()}`);

console.log('3. Putting the scheduler online');
const report = path.join(tmpdir(), `rex-scheduler-${randomBytes(6).toString('hex')}.ndjson`);
const deployed = wrangler(['deploy'], {env: {...process.env, WRANGLER_OUTPUT_FILE_PATH: report}});
const lines = existsSync(report) ? readFileSync(report, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
rmSync(report, {force: true});
if (deployed.status) stop('The scheduler did not go online. What Cloudflare said is above.');
const url = lines.flatMap((l) => (l.type === 'deploy' ? (l.targets ?? []) : [])).find((t) => /^https:\/\/[^\s]+\.workers\.dev/.test(t));
if (!url) stop('The scheduler is online, but its address could not be read. Find it in the Cloudflare dashboard under Workers, and put it in .env as SCHEDULER_URL.');

console.log('4. Giving it the Instagram token');
const secret = process.env.SCHEDULER_SECRET?.trim() || randomBytes(32).toString('hex');
for (const [name, value] of [['INSTAGRAM_ACCESS_TOKEN', token], ['SCHEDULER_SECRET', secret]]) {
  const r = wrangler(['secret', 'put', name], {input: value, stdio: ['pipe', 'pipe', 'pipe']});
  if (r.status) stop(`${name} was not stored.\n${r.stderr.trim()}`);
}

let env = existsSync(envFile) ? readFileSync(envFile, 'utf8') : '';
for (const [key, value] of [['SCHEDULER_URL', url.replace(/\/+$/, '')], ['SCHEDULER_SECRET', secret]]) {
  const line = new RegExp(`^#?${key}=.*$`, 'm');
  env = line.test(env) ? env.replace(line, () => `${key}=${value}`) : `${env.replace(/\n*$/, '\n')}${env.includes('SCHEDULER_URL=') ? '' : '\n# The cloud scheduler, written by npm run scheduler:setup\n'}${key}=${value}\n`;
}
writeFileSync(envFile, env, {mode: 0o600});

console.log(`\nDone. The scheduler is at ${url}\nRestart the app (npm run app). "Post it later" is then on every finished video's Instagram card.\n`);
