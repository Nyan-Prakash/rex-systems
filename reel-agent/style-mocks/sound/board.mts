/**
 * A sound board for the blueprint style's sounds (src/pipeline/sheetsound.ts): each on a button, alone and as it is used.
 *
 *     npx tsx style-mocks/sound/board.mts
 *
 * It writes style-mocks/sound/board.html, with the sounds inside it. They are tuned as for the Pepsi reel (D minor).
 */
import {spawnSync} from 'node:child_process';
import {mkdtempSync, readFileSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {bloom, drop, impact, KNOCK, ladder, NOTE, paper, pluck, riser, swipe, tap, thock, Track, whoosh, type Pcm} from '../../src/pipeline/sheetsound';

const notes = ladder([5, 7, 9, 0, 2]);
const rung = (n: number) => notes[n];

type Put = (pcm: Pcm, t: number, gain: number, pan?: number | ((u: number) => number), room?: number) => void;
type Sound = {name: string; where: string; dur: number; make: (put: Put) => void};
const F = (frames: number) => frames / 30;

const single: Sound[] = [
  {name: 'Knock', where: 'A line of big type lands', dur: 0.7, make: (put) => put(thock(rung(KNOCK)), 0.02, 0.5)},
  {name: 'Heavy knock', where: 'The last line of a headline, or a figure finishing its count', dur: 0.7, make: (put) => put(thock(rung(KNOCK + 2), 1.3), 0.02, 0.62)},
  {name: 'Tap', where: 'A line of a quote, a tick of a count, a figure beside the thread', dur: 0.5, make: (put) => put(tap(rung(KNOCK + 2)), 0.02, 0.22)},
  {name: 'Note', where: 'A highlight starts, a figure lands', dur: 1.3, make: (put) => put(pluck(rung(NOTE)), 0.02, 0.22, 0, 0.35)},
  {name: 'Paper', where: 'A screenshot is set down on the sheet', dur: 0.6, make: (put) => put(paper(5), 0.02, 0.3, 0, 0.22)},
  {name: 'Pen', where: 'The highlighter drawn across a line', dur: 0.7, make: (put) => put(swipe(F(10), 9), 0.02, 0.09, (u) => -0.3 + 0.6 * u)},
  {name: 'Travel', where: 'The camera goes across to the next card', dur: 1.4, make: (put) => put(whoosh(1.0, 1, 4), 0.02, 0.26, (u) => 0.75 * (1 - u) ** 1.5 - 0.19 * u, 0.25)},
  {name: 'Travel down', where: 'The camera drops to the card below', dur: 1.4, make: (put) => put(whoosh(1.0, 0.72, 5), 0.02, 0.26, 0, 0.25)},
  {name: 'Travel up', where: 'The camera climbs to the card above', dur: 1.4, make: (put) => put(whoosh(1.0, 1.4, 6), 0.02, 0.26, 0, 0.25)},
  {name: 'Swell', where: "Just before the hook's big moment", dur: 1.0, make: (put) => put(riser(0.7), 0.02, 0.3, 0, 0.1)},
  {name: 'Hit', where: "The hook's big moment", dur: 1.6, make: (put) => put(impact(rung(KNOCK)), 0.02, 1, 0, 0.3)},
  {name: 'Shrink', where: "The hook's number falls to what became of it", dur: 0.7, make: (put) => put(drop(), 0.02, 0.2)},
  {name: 'Closing chord', where: 'The last words, over the whole sheet', dur: 2.8, make: (put) => put(bloom([rung(3), rung(6), rung(8), rung(10)]), 0.02, 0.22, 0, 0.6)},
];

const lines = (put: Put, n: number, first: number, step: number) => {
  for (let i = 0; i < n; i++) {
    const last = i === n - 1;
    put(thock(rung(KNOCK + i), last ? 1.3 : 1), F(first + i * step), last ? 0.62 : 0.5);
    if (last) put(pluck(rung(NOTE + i)), F(first + i * step), 0.24, 0, 0.35);
  }
};
const moments: Sound[] = [
  {name: 'Travel, then a headline', where: 'The camera crosses and three lines of type land, each a step higher', dur: 2.6, make: (put) => {
    put(whoosh(F(30) + 0.12, 1, 4), 0, 0.26, (u) => 0.75 * (1 - u) ** 1.5 - 0.19 * u, 0.25);
    lines(put, 3, 22, 6);
  }},
  {name: 'A screenshot, three lines marked', where: 'Paper down, then the pen and a note for each highlight', dur: 2.6, make: (put) => {
    put(whoosh(F(30) + 0.12, 1, 7), 0, 0.26, (u) => 0.75 * (1 - u) ** 1.5 - 0.19 * u, 0.25);
    put(paper(6), F(20), 0.3, 0, 0.22);
    for (let i = 0; i < 3; i++) {
      put(swipe(F(10), 9 + i), F(26 + i * 8), 0.09, (u) => -0.3 + 0.6 * u);
      put(pluck(rung(NOTE + i)), F(27 + i * 8), 0.2, 0, 0.35);
    }
  }},
  {name: 'A figure counts up', where: 'It ticks up, slowing, then lands and rings', dur: 2.4, make: (put) => {
    put(thock(rung(KNOCK)), F(3), 0.5);
    for (let i = 1; i < 10; i++) put(tap(rung(KNOCK + 1 + Math.floor(i / 2))), F(3 + 22 * (1 - (1 - i / 10) ** (1 / 3))), 0.1 + i * 0.008);
    put(thock(rung(KNOCK + 2), 1.3), F(25), 0.6);
    [0, 2, 4].forEach((s, i) => put(pluck(rung(NOTE + s)), F(25) + i * 0.07, 0.22, [-0.25, 0.25, 0][i], 0.4));
  }},
  {name: 'A quote', where: 'Three lines come on with a tap each', dur: 1.6, make: (put) => {
    for (let i = 0; i < 3; i++) put(tap(rung(KNOCK + 2 + i)), F(3 + i * 4), 0.22);
    put(pluck(rung(NOTE + 2)), F(11), 0.16, 0, 0.35);
  }},
  {name: "The hook's big moment", where: 'The swell, the hit and a high note over it', dur: 2.6, make: (put) => {
    put(riser(0.7), 0.05, 0.3, 0, 0.1);
    put(impact(rung(KNOCK)), 0.75, 1, 0, 0.3);
    put(pluck(rung(NOTE + 4)), 0.77, 0.18, 0, 0.5);
  }},
  {name: 'The ending', where: 'The camera draws back, the closing words land, the chord resolves', dur: 4.2, make: (put) => {
    put(whoosh(F(32) + 0.2, 0.6, 91), 0, 0.28, 0, 0.35);
    lines(put, 3, 24, 7);
    put(bloom([rung(3), rung(6), rung(8), rung(10)]), F(38), 0.22, 0, 0.6);
  }},
];

const tmp = mkdtempSync(path.join(tmpdir(), 'board-'));
const render = (s: Sound, i: number) => {
  const track = new Track(s.dur);
  s.make((pcm, t, gain, pan, room) => {
    const peak = pcm.reduce((m, v) => Math.max(m, Math.abs(v)), 0) || 1;
    track.put(pcm, t, gain / peak, pan, room);
  });
  track.finish();
  const [wav, mp3] = [path.join(tmp, `${i}.wav`), path.join(tmp, `${i}.mp3`)];
  writeFileSync(wav, track.wav());
  spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', wav, '-b:a', '160k', mp3]);
  return `data:audio/mpeg;base64,${readFileSync(mp3).toString('base64')}`;
};
const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
let n = 0;
const button = (s: Sound) => `<button data-src="${render(s, n++)}"><span class="play"></span><span><b>${esc(s.name)}</b><i>${esc(s.where)}</i></span></button>`;

writeFileSync(path.join(import.meta.dirname, 'board.html'), `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Reel sounds</title>
<style>
  body { margin: 0; padding: 32px 24px 48px; background: #0d2260; color: #f3efe4; font: 16px/1.4 "Helvetica Neue", Helvetica, Arial, sans-serif; }
  main { max-width: 860px; margin: 0 auto; }
  h1 { font: 900 44px/0.95 "Avenir Next Condensed", "Helvetica Neue", sans-serif; letter-spacing: -0.02em; text-transform: uppercase; margin: 0 0 8px; }
  h2 { font-size: 13px; letter-spacing: 0.12em; text-transform: uppercase; border-top: 2px solid #f3efe4; padding-top: 10px; margin: 36px 0 14px; }
  p { margin: 0; max-width: 60ch; opacity: 0.8; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); gap: 10px; }
  button { display: flex; gap: 12px; align-items: center; text-align: left; padding: 14px; background: rgba(243, 239, 228, 0.07); color: inherit; border: 1px solid rgba(243, 239, 228, 0.35); border-radius: 4px; font: inherit; cursor: pointer; }
  button:hover { background: rgba(243, 239, 228, 0.14); }
  button:focus-visible { outline: 3px solid #ff6b57; outline-offset: 2px; }
  button.on { border-color: #ff6b57; background: rgba(255, 107, 87, 0.16); }
  b { display: block; }
  i { display: block; font-style: normal; font-size: 13px; opacity: 0.72; }
  .play { flex: none; width: 0; height: 0; border-left: 14px solid #ff6b57; border-top: 9px solid transparent; border-bottom: 9px solid transparent; }
</style>
<main>
  <h1>Reel sounds</h1>
  <p>Press a button to hear a sound. They are tuned as they were for the Pepsi reel, whose music is in D minor; in another reel the notes follow that reel's music.</p>
  <h2>As they are used</h2>
  <div class="grid">${moments.map(button).join('')}</div>
  <h2>One at a time</h2>
  <div class="grid">${single.map(button).join('')}</div>
</main>
<script>
  let playing = null;
  for (const b of document.querySelectorAll('button')) {
    const a = new Audio(b.dataset.src);
    a.onended = () => b.classList.remove('on');
    b.onclick = () => {
      if (playing) { playing.a.pause(); playing.b.classList.remove('on'); }
      a.currentTime = 0; a.play(); b.classList.add('on'); playing = {a, b};
    };
  }
</script>
</html>
`);
console.log(`${n} sounds in board.html`);
