import {askClaude} from './direct';
import {MOODS, type Mood} from './mix';

export function storyPrompt(lines: string[]): string {
  return `Below is what is said in a short vertical video, one numbered line at a time. Its background music is being chosen and shaped.

1. Choose the one kind of music it should have, from how the story is told as a whole, not from single words.
- caper: a scam, a fraud, a fake, a scheme, or somebody getting away with something until they did not. The music is sly heist funk.
- mischief: a marketing stunt, a product or a business decision that went absurdly wrong, told for how silly it was. The music is plucked strings over a beat.
- stakes: big money and one decision: a deal turned down, a bet that sank a company, a rise and a collapse, told straight and for its scale more than its silliness. The music is a piano over a hard beat.
- dark: a story told as one in which people died, were badly hurt or lost their savings, where the telling stays on that harm. The music is a bare, heavy beat.
Go by the telling, not the subject: a blunder told lightly is mischief even if somebody was hurt along the way and it is mentioned in passing. When a story is both a scam and a blunder, it is a caper if somebody set out to deceive and mischief if nobody did. Between mischief and stakes, it is mischief when the point is how silly the idea was and stakes when the point is how much it cost.

2. Name the line the story turns on: the one line where what was going well goes wrong, the catch is revealed, or the surprise lands. The music stops just before that line so it is said over silence. It is never the first two lines or the last one. If the story has no such line, give null.

Reply with only a JSON object, no prose and no code fence:
{"mood":"mischief","turn":7}

What is said:
${lines.map((l, i) => `${i}\t${l}`).join('\n')}`;
}

/** The mood in a reply, or null when it names none of them. */
export function readMood(reply: unknown): Mood | null {
  const m = (reply as {mood?: unknown} | null)?.mood;
  return typeof m === 'string' && MOODS.includes(m.trim().toLowerCase() as Mood) ? (m.trim().toLowerCase() as Mood) : null;
}

/** The line a reply says the story turns on, or null when it names none that can be one. */
export function readTurn(reply: unknown, lines: number): number | null {
  const t = (reply as {turn?: unknown} | null)?.turn;
  return typeof t === 'number' && Number.isInteger(t) && t >= 2 && t < lines - 1 ? t : null;
}

/** Claude reads what is said, and names the mood of its music and the line it turns on. Null when it cannot be asked. */
export function readStory(lines: string[], ask: (text: string) => unknown = askClaude): {mood: Mood | null; turn: number | null} | null {
  try {
    const reply = ask(storyPrompt(lines));
    return {mood: readMood(reply), turn: readTurn(reply, lines.length)};
  } catch {
    return null;
  }
}
