import assert from 'node:assert/strict';
import {test} from 'node:test';
import {applyEdits, check, failing, measuredPace, numbersIn, parseScript, readyToFilm, withOpening} from './checks.ts';
import type {Fact, Line, Opening} from './checks.ts';

// Run with: npx tsx --test src/scripts/checks.test.ts

const fact = (id: string, claim: string, more: Partial<Fact> = {}): Fact => ({id, claim, source: 'a source', url: '', status: 'verified', ...more});
/** A small made-up fact sheet, shaped like a real one. */
const FACTS: Fact[] = [
  fact('f1', 'Acme Mining was a small penny-stock company.', {tells: 'who'}),
  fact('f2', 'At its peak Acme was worth over C$6 billion (Canadian dollars).', {tells: 'claim'}),
  fact('f3', 'Acme said its deposit held about 71 million ounces of gold, one of the largest gold finds ever claimed.', {tells: 'claim'}),
  fact('f4', 'A partner drilled seven holes, which "indicate insignificant amounts of gold."', {tells: 'outcome'}),
  fact('f5', "Acme's chief geologist died after falling from a helicopter.", {tells: 'after', care: 'Nothing may suggest a cause.', careWords: ['helicopter', 'fell']}),
  fact('f6', 'An audit found gold had been added to the rock samples.', {tells: 'how'}),
  fact('f7', 'Some of the added gold reportedly came from jewelry.', {tells: 'detail'}),
  fact('f8', 'According to one newspaper, about 40,000 investors lost money.', {status: 'attributed', tells: 'after'}),
  fact('f9', 'The geologist is rumoured to have faked his death.', {status: 'unverified', tells: 'after'}),
];
const line = (say: string, facts: string[] = [], more: Partial<Line> = {}): Line => ({say, text: '', visual: '', facts, kind: facts.length ? 'fact' : 'reaction', ...more});
const GOOD: Line[] = [
  line('A penny stock turned into a company worth over six billion Canadian dollars.', ['f1', 'f2']),
  line('But somebody checked the gold.', ['f4'], {mark: 'turn'}),
  line('They said they had about seventy-one million ounces of it.', ['f3']),
  line('On paper.'),
  line('So a partner drills seven holes.', ['f4'], {mark: 'turn'}),
  line('And they "indicate insignificant amounts of gold."', ['f4']),
  line('Not the word you want.'),
  line('So how do you get that much gold out of that?', [], {kind: 'question', mark: 'opens'}),
  line('You bring your own, because an audit found gold added to the samples.', ['f6'], {mark: 'turn'}),
  line('Some of it reportedly came from jewelry.', ['f7']),
];
const script = (beats: Line[]) => ({idea: {seconds: 60}, facts: FACTS, beats, plan: {gives: 'hint' as const, question: 'What did they find?', worst: 'f4', lastFact: 'f7'}});
const failed = (beats: Line[]) => failing(check(script(beats))).map((c) => c.label);

test('numbers are read the way they are said', () => {
  assert.deepEqual(numbersIn('About two hundred twenty thousand people, in nineteen ninety-six'), [220000, 1996]);
  assert.deepEqual(numbersIn('seventy-one million ounces, C$6 billion, 40,000 investors, US$84 million'), [71e6, 6e9, 40000, 84e6]);
  assert.deepEqual(numbersIn('a hundred pounds, two thousand five hundred, two hundred and twenty'), [100, 2500, 220]);
  assert.deepEqual(numbersIn('one thing, though'), []);
});

test('a careful script has nothing that blocks filming', () => {
  assert.deepEqual(failed(GOOD), []);
  assert.ok(readyToFilm(check(script(GOOD))));
});

test('accuracy problems block filming', () => {
  const swap = (i: number, b: Line) => GOOD.map((old, k) => (k === i ? b : old));
  assert.deepEqual(failed(swap(2, line('They said they had ninety million ounces of it.', ['f3']))), ['Numbers belong to the line']);
  assert.deepEqual(failed(swap(0, line('A penny stock turned into a company worth over six billion dollars.', ['f1', 'f2']))), ['Money says its currency']);
  assert.deepEqual(failed(swap(2, line('It was the biggest gold find in history.', ['f3']))), ['No bigger claim than the fact']);
  assert.deepEqual(failed(swap(2, line('About forty thousand investors lost money.', ['f8']))), ['Attributed facts say who says so']);
  assert.deepEqual(failed(swap(2, line('One newspaper says about forty thousand investors lost money.', ['f8']))), []);
  assert.deepEqual(failed(swap(2, line('And the geologist faked the whole thing.', ['f9']))), ['No unverified facts']);
  assert.deepEqual(failed(swap(5, line('And they "found basically no gold at all."', ['f4']))), ['Quoted words are on the sheet']);
  assert.deepEqual(failed(swap(3, line('Follow for more.'))), ['No call to follow, comment or share']);
  assert.deepEqual(failed(swap(2, line('Right before the results, the chief geologist fell from a helicopter.', ['f5']))), ['Nothing is hinted about a death']);
});

test('a death told plainly passes, and a reaction straight after it is only a hint', () => {
  const beats = [...GOOD.slice(0, 5), line('The chief geologist dies after falling from a helicopter.', ['f5']), ...GOOD.slice(5)];
  assert.deepEqual(failed(beats), []);
  const after = [...GOOD.slice(0, 5), line('The chief geologist dies after falling from a helicopter.', ['f5']), line('Huh.'), ...GOOD.slice(5)];
  assert.deepEqual(failed(after), []);
  assert.ok(check(script(after)).some((c) => !c.ok && c.label === 'A death is told plainly'));
});

test('a script told by date gets hints, not blocks', () => {
  const flat: Line[] = [
    line('Acme Mining was a small penny-stock company.', ['f1'], {kind: undefined}),
    line('Then it was worth over six billion Canadian dollars.', ['f2'], {kind: undefined}),
    line('Then a partner drilled seven holes.', ['f4'], {kind: undefined}),
    line('Then an audit found gold had been added to the samples.', ['f6'], {kind: undefined}),
  ];
  const cs = check({idea: {seconds: 30}, facts: FACTS, beats: flat});
  assert.deepEqual(failing(cs), []);
  const hints = cs.filter((c) => !c.ok).map((c) => c.label);
  for (const want of ['Told, not listed by date', 'Lines follow from each other', 'A question is always open']) assert.ok(hints.includes(want), want);
});

test("the writer's reply is read into a plan and lines", () => {
  const p = parseScript(`PLAN
opening gives: hint
question it leaves: What did they find?
most ridiculous fact: f4
last line rests on: f7
left out: f8, f9 (not needed)
OTHER PLANS
- Outcome first: open on the audit.
SCRIPT
1. A penny stock turned into a company worth over six billion Canadian dollars. [f1, f2]
> But somebody checked the gold. [f4]
~ On paper.
~ Sure.
+ So how do you get that much gold out of that? [f3 ?]
Some of it reportedly came from jewelry. [f7]`, new Set(FACTS.map((f) => f.id)));
  assert.deepEqual(p.plan, {gives: 'hint', question: 'What did they find?', worst: 'f4', lastFact: 'f7', leftOut: 'f8, f9 (not needed)'});
  assert.equal(p.otherPlans, '- Outcome first: open on the audit.');
  assert.deepEqual(p.beats.map((b) => [b.kind, b.mark, b.facts.join()]), [['fact', '', 'f1,f2'], ['fact', 'turn', 'f4'], ['reaction', '', ''], ['question', 'opens', 'f3'], ['fact', '', 'f7']]);
  assert.deepEqual(p.beats[2].options, ['On paper.', 'Sure.']);
  assert.equal(p.beats[0].say, 'A penny stock turned into a company worth over six billion Canadian dollars.');
});

test('an edit changes only the lines it names', () => {
  const out = applyEdits(GOOD, [{line: 4, say: 'Sure.'}, {line: 7, cut: true}, {after: 9, say: 'Which is one way to find gold.', kind: 'reaction'}], new Set(FACTS.map((f) => f.id)));
  assert.equal(out.length, GOOD.length);
  assert.equal(out[3].say, 'Sure.');
  assert.equal(out[8].say, 'Which is one way to find gold.');
  assert.deepEqual(out.filter((b) => GOOD.includes(b)).length, 0, 'lines are copies, never the same objects');
  for (const i of [0, 1, 2, 4, 5]) assert.deepEqual(out[i], GOOD[i]);
  assert.throws(() => applyEdits(GOOD, [{line: 40, say: 'x'}], new Set()));
});

test('another opening is swapped in with its cuts', () => {
  const o: Opening = {gives: 'outcome', say: 'A company worth over six billion Canadian dollars had a gold find with almost no gold in it.', text: '', facts: ['f2', 'f4'], question: 'How?', patches: [{line: 2, cut: 'But somebody checked the gold.'}]};
  const out = withOpening(GOOD, o);
  assert.equal(out.length, GOOD.length - 1);
  assert.equal(out[0].say, o.say);
  assert.equal(out[1].say, GOOD[2].say);
  assert.throws(() => withOpening(GOOD, {...o, patches: [{line: 3, cut: 'words that are not there'}]}));
});

test('pace is the median of distinct cuts, and 140 until there are three', () => {
  const cut = (words: number, seconds: number) => ({words: Array(words).fill(0), durationMs: seconds * 1000});
  assert.equal(measuredPace([cut(135, 48), cut(135, 48)]), 140);
  assert.equal(measuredPace([cut(150, 60), cut(180, 60), cut(210, 60), cut(210, 60)]), 180);
});
