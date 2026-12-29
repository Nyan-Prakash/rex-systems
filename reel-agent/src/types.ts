import {z} from 'zod';

export type Word = {text: string; startMs: number; endMs: number};

/** The fixed layout vocabulary. The director may not invent others. */
export const LAYOUTS = ['full', 'cutout_over', 'split', 'full_animation', 'corner'] as const;
export type Layout = (typeof LAYOUTS)[number];

export const insertSchema = z.discriminatedUnion('type', [
  z.object({type: z.literal('none')}),
  z.object({type: z.literal('headline'), title: z.string()}),
  z.object({type: z.literal('bullets'), title: z.string().optional(), items: z.array(z.string()).min(1).max(4)}),
  z.object({type: z.literal('stat'), value: z.string(), label: z.string()}),
  z.object({type: z.literal('keywords'), items: z.array(z.string()).min(1).max(6)}),
  /**
   * A real artifact: a screenshot of an article or filing, a photo, a map. `src` is a file under the run's
   * public folder, `aspect` its width over height, `marks` the phrases to highlight as [x, y, w, h] shares
   * of the image, `dark` says the image is light text on dark. Archive style only.
   *
   * `treatment` is the one loud thing done to the print, chosen for what the line means: 'redact' hides the
   * marked words under bars that slide off (a secret, a cover-up), 'focus' pushes in on them and dims the rest
   * (the document the story turns on), 'scroll' reads down a tall capture from its headline to `scrollTo`,
   * the passage's place as a share of the image height. `stack` leaves the evidence shown before it lying underneath.
   *
   * `clip` is a short silent video under the run's public folder, played in the print's place from when the camera
   * reaches it and repeated while it is in shot: footage of the thing itself, such as an advertisement or a news report.
   * `src` is then a still from it, shown until it starts, and `aspect` is the clip's own. A clip takes no marks.
   */
  z.object({
    type: z.literal('evidence'),
    src: z.string(),
    credit: z.string(),
    aspect: z.number().positive(),
    marks: z.array(z.array(z.number()).length(4)).optional(),
    dark: z.boolean().optional(),
    treatment: z.enum(['redact', 'focus', 'scroll']).optional(),
    scrollTo: z.number().optional(),
    stack: z.boolean().optional(),
    clip: z.string().optional(),
  }),
  /** A quotation drawn as a typed card, for when there is no image of the source. Archive style only. */
  z.object({type: z.literal('quote'), text: z.string(), source: z.string()}),
]);
export type Insert = z.infer<typeof insertSchema>;

export const sceneSchema = z.object({
  startMs: z.number(),
  endMs: z.number(),
  layout: z.enum(LAYOUTS),
  insert: insertSchema,
  /** Times (ms) of emphasised words, used for punch-in zooms. */
  emphasisMs: z.array(z.number()),
  /** The spoken line this scene covers, for review. */
  line: z.string(),
  /**
   * Blueprint style only: which way the camera travels over the sheet to reach this scene, chosen for what the line
   * means. 'right' is the next thing in the story, 'down' a fall, 'up' a rise. Without one it travels right. With 'stay'
   * it does not travel: the insert is laid on top of the one before, where the camera already is.
   */
  move: z.enum(['right', 'down', 'up', 'stay']).optional(),
  /** Blueprint style only: a short figure set beside the line the camera follows into this scene, such as "−90%". */
  link: z.string().optional(),
});
export type Scene = z.infer<typeof sceneSchema>;

export const brandSchema = z.object({
  bg: z.string(),
  bg2: z.string(),
  accent: z.string(),
  accent2: z.string(),
  text: z.string(),
  font: z.string(),
});
export type Brand = z.infer<typeof brandSchema>;

/** The animated openings a take can start with. Times are milliseconds into the cut. */
export const openingSchema = z.discriminatedUnion('kind', [
  // A number races up, then is smashed on the word.
  z.object({kind: z.literal('number'), endMs: z.number(), hitMs: z.number(), label: z.string(), prefix: z.string().default(''), value: z.number(), suffix: z.string().default(''), unit: z.string().default(''), stamp: z.string().default(''), after: z.object({value: z.number(), label: z.string().default(''), note: z.string().default('')}).optional()}),
  // A paper figure pops up on a little stage beside a sign, and what they said is slapped on.
  z.object({kind: z.literal('popup'), endMs: z.number(), hitMs: z.number(), signMs: z.number(), upMs: z.number(), sign: z.string(), tagline: z.string().default(''), quote: z.string(), caption: z.string().default('')}),
  // A typed note with the key words under a black bar, which is ripped off on the word.
  z.object({kind: z.literal('blackout'), endMs: z.number(), hitMs: z.number(), left: z.string().default(''), right: z.string().default(''), text: z.string(), hidden: z.string()}),
  // Two cards face each other; on the word one of them is crossed out.
  z.object({kind: z.literal('versus'), endMs: z.number(), hitMs: z.number(), secondMs: z.number(), leftLabel: z.string(), leftValue: z.string(), rightLabel: z.string(), rightValue: z.string(), loser: z.enum(['left', 'right'])}),
  // A case file on the person or company at the centre of the story, stamped on the word.
  z.object({kind: z.literal('casefile'), endMs: z.number(), hitMs: z.number(), name: z.string(), lines: z.array(z.object({label: z.string(), value: z.string()})).max(3), stamp: z.string()}),
  // A pin lands on a paper map (drawn, not a real one), and a note unrolls from it on the word.
  z.object({kind: z.literal('map'), endMs: z.number(), hitMs: z.number(), secondMs: z.number(), place: z.string(), note: z.string()}),
  // A counter runs from one number to another and stops dead on the word.
  z.object({kind: z.literal('countdown'), endMs: z.number(), hitMs: z.number(), label: z.string(), from: z.number(), to: z.number(), unit: z.string().default(''), after: z.string().default('')}),
  // Blocks stack up while the story is set up, and topple on the word.
  z.object({kind: z.literal('stack'), endMs: z.number(), hitMs: z.number(), label: z.string(), top: z.string(), after: z.string()}),
  // A photo of the story's subject lands on the sheet, the page that proves the line is thrown over its corner and
  // marked, and on the word a figure is stamped over both. `photo` and `page` are files under the run's public folder.
  z.object({
    kind: z.literal('pile'),
    endMs: z.number(),
    hitMs: z.number(),
    secondMs: z.number(),
    value: z.string(),
    line: z.string().default(''),
    photo: z.object({src: z.string(), aspect: z.number().positive(), credit: z.string().default('')}),
    page: z.object({src: z.string(), aspect: z.number().positive(), credit: z.string().default(''), marks: z.array(z.array(z.number()).length(4)).default([]), dark: z.boolean().optional()}).optional(),
  }),
  // The speaker is thrown into the frame, then each piece of the line is thrown down as it is said: a photo of the
  // subject, the first figure over it, a line under that, a print of the first evidence. On the turn the pile is
  // whipped away and the camera goes to the speaker's face, with a word stamped over their head; then the lead-in
  // lands a word at a time and the figure the line turns on takes the frame. `photo` and `print` are files under the
  // run's public folder. Without `stamp` there is no close-up. Blueprint style only.
  z.object({
    kind: z.literal('slam'),
    endMs: z.number(),
    hitMs: z.number(),
    firstMs: z.number(),
    lineMs: z.number(),
    turnMs: z.number().optional(),
    stampMs: z.number().optional(),
    leadMs: z.number(),
    first: z.string(),
    line: z.string().default(''),
    stamp: z.string().default(''),
    lead: z.string().default(''),
    value: z.string(),
    photo: z.object({src: z.string(), aspect: z.number().positive(), credit: z.string().default('')}).optional(),
    print: z.object({src: z.string(), aspect: z.number().positive(), credit: z.string().default(''), clip: z.string().optional()}).optional(),
  }),
  // A question with three answers; on the word two are struck out.
  z.object({kind: z.literal('quiz'), endMs: z.number(), hitMs: z.number(), question: z.string(), options: z.array(z.string()).length(3), answer: z.number().int().min(0).max(2)}),
]);
export type Opening = z.infer<typeof openingSchema>;

export const reelPropsSchema = z.object({
  video: z.string(),
  /** The whole take cut out. Only there for films, and for edits made before cutouts were per scene. */
  foreground: z.string(),
  /** The stretches of the take that are cut out, in frames. When set, these are used and `foreground` is not. */
  cutouts: z.array(z.object({src: z.string(), from: z.number(), frames: z.number()})).optional(),
  durationMs: z.number(),
  fps: z.number(),
  width: z.number(),
  height: z.number(),
  words: z.array(z.object({text: z.string(), startMs: z.number(), endMs: z.number()})),
  scenes: z.array(sceneSchema),
  brand: brandSchema,
  captions: z.boolean(),
  punchIns: z.boolean(),
  /** The opening's on-screen title, shown from the first frame until `endMs`. Archive style only. */
  hook: z.object({text: z.string(), endMs: z.number()}).optional(),
  /** An animated opening, played above the speaker's head while the hook is said. It replaces the title and the first evidence until it ends. */
  opening: openingSchema.optional(),
  /**
   * 'cartoon' draws the timeline as a Lemo-Opuscar Mid-century Cartoon, the speaker in a badge. 'archive' shows real evidence on a dark desk.
   * 'blueprint' lays the evidence out on one sheet of dark blue paper, and a camera travels over it. Default: motion graphics.
   */
  style: z.enum(['graphics', 'cartoon', 'archive', 'blueprint']).optional(),
  /** Blueprint style only: the story in a few words, set large when the camera draws back at the end to show the whole sheet. */
  closing: z.string().optional(),
  /** Name of an animation-led film in src/films. When set, it replaces the layout timeline. */
  film: z.string().optional(),
});
export type ReelProps = z.infer<typeof reelPropsSchema>;
