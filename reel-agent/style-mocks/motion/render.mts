// Renders a motion mock. Arguments: the entry file, the composition, the output name, then frame numbers for stills (none renders the clip).
//   npx tsx style-mocks/motion/render.mts index.tsx Motion motion-options.mp4
//   npx tsx style-mocks/motion/render.mts travel.tsx Travel travel-example.mp4 50 86 130
import {rmSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {bundle} from '@remotion/bundler';
import {renderMedia, renderStill, selectComposition} from '@remotion/renderer';
import {chromeFromCache} from '../../src/pipeline/render.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const [entry = 'index.tsx', id = 'Motion', output = 'motion-options.mp4', ...stills] = process.argv.slice(2);
const serveUrl = await bundle({entryPoint: path.join(here, entry), publicDir: path.join(here, 'public')});
try {
  const browserExecutable = await chromeFromCache();
  const composition = await selectComposition({serveUrl, id, browserExecutable});
  if (stills.length) {
    for (const frame of stills.map(Number)) await renderStill({composition, serveUrl, output: path.join(here, `still-${String(frame).padStart(3, '0')}.png`), frame, browserExecutable});
  } else {
    await renderMedia({composition, serveUrl, codec: 'h264', crf: 18, outputLocation: path.join(here, '..', output), browserExecutable});
  }
} finally {
  rmSync(serveUrl, {recursive: true, force: true});
}
