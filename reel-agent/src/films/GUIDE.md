# Staging a film

A film is the whole picture of one reel, drawn for one take: a cartoon in the Mid-century style from
Lemo-Opuscar, timed to that take's words. The speaker's voice runs under all of it and the speaker shows
up in a round badge now and then. `brex.ts` is the model to follow; read it before writing one.

## The file

One TypeScript file, `// @ts-nocheck` on the first line, importing only from `../../toon/kit` and
`../../toon/toon.js` (from `src/films/made/`). It exports:

- `drawBack(ctx, t, W, H)`: everything behind the speaker's badge. `t` is seconds into the reel.
  Call `setClock(t)` first, then draw the scene that `t` falls in.
- `drawFront(ctx, t, W, H)`: what passes in front of the badge: the wipes between scenes, and things
  that fall or fly across. Call `setClock(t)` first.
- `face`: when the speaker is on screen: `{from, to, mode, cx, cy, r, fill}`. `mode: 'cutout'` is the speaker
  cut out over the flat colour `fill`; `'circle'` is the take as filmed. `cx`, `cy` and `r` are shares of the
  frame's width, height and width.
- `sfx`: sound cues `{t, kind, gain?}`. Kinds: whoosh, pop, thud, coin, tick, rise, ding, slice, fall.

Drawing is plain functions of `t`: nothing is remembered between frames, and nothing may be random
(use `hash(i, k)` and seeds). Write one function per scene, a table of scene starts `S`, and pick the
scene by time, as `brex.ts` does.

## The frame

- 1080 wide, 1920 tall, 30 frames a second.
- The captions sit in a card centred at y 1565. Keep pictures and lettering above y 1440; only
  ground, floor and background may run under the captions.
- The top 90 px can be covered by the phone's own interface: no lettering above y 100.
- A person is about 570 units tall at scale 1, drawn from the feet: `person(ctx, x, feetY, s, opts, t)`.
  Main characters at scale 0.9 to 1.35; nobody under 0.75, or the face is lost on a phone.
- Lettering: headline 110 to 180 px, cards 44 to 62 px, labels 40 to 56 px. Give long lettering a `maxW`.
  Nothing may run off the sides: keep 40 px of margin.

## The speaker

- Open on the speaker and close on the speaker, both as `cutout` (about `cx 0.5, cy 0.6, r 0.33`),
  with the headline above the badge and props either side of it.
- One or two short `circle` moments in the middle, on lines that are the speaker's own reaction
  or a turn in the story.
- The speaker is on screen for at most a third of the reel. Cutout time costs render time: keep all
  cutout cues under 12 seconds together.
- While a badge is up, nothing in `drawBack` may matter underneath it, and nothing in `drawFront` may
  cross the face.

## Staging

- One scene per thought: 2.5 to 6 seconds. A new scene starts on the first word of its line.
- Every scene after the opening has a picture that tells its line: characters doing the thing, the
  place, the object. Lettering alone is not a scene, except a short punch line on the speaker.
- Characters carry the story. Give each one a fixed look (a constant of person options) and reuse it
  whenever they return. Use faces (`happy`, `sad`, `wow`, `smug`, `laugh`, `neutral`) and arms to act the line.
- Things arrive on the word that names them: `pop(t, wordTime)`. Read the word times; do not guess.
- At most three pieces of lettering on screen at once, and only words the speaker says or plain labels
  for what is drawn. Never add a fact, a name, a number or a date the speaker does not say.
- A transcript can hold a restart: the same phrase said twice. Stage one scene across both; do not
  show the same thing arriving twice.
- Change the background colour from scene to scene, and put a colour wipe (`wipe`) on most scene
  changes, in the colour of the scene that is arriving.
- Harm to a person is implied or kept small and bloodless. No real person's likeness, no logos.

## Props

`kit.ts` has the props: read its exports and how each is called. When the story needs something the
kit does not have, draw it in the film file with `shape`, `ink`, `plane`, `ellipse`, `rect`, `rrect`
and `spline`, the way the kit's own props are built: flat colour from `PAL`, an ink outline with
`breaks`, a little `grain`, a `seed` per shape. Do not change `kit.ts` or `toon.js`.

## Sound

Sparse: a whoosh on a wipe, one sound for the thing that arrives on a beat, a thud for a stamp.
Fewer than one cue a second.

## Checking

Render frames and look at them before calling a film done:

    npx tsx src/pipeline/frames.ts <run> --film <film> --at 1.5,3.2,4.6 --cols 6

It first runs the film through every moment of the reel and reports the first error; then it writes
`runs/<run>/frames.png`, the frames side by side in time order. Look for: lettering or pictures cut
off at an edge or run into each other; anything under the captions card or over the speaker's
face; people too small; a scene that is empty for its first second; a scene whose picture does not
say its line.
