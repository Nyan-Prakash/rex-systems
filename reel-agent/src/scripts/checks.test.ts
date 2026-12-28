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
// The sample scripts are short, so they are checked as 30-second tellings.
const script = (beats: Line[]) => ({idea: {seconds: 30}, facts: FACTS, beats, plan: {gives: 'hint' as const, question: 'What did they find?', worst: 'f4', lastFact: 'f7'}});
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
  assert.deepEqual(failing(cs).map((c) => c.label), ['Long enough to tell the story']); // four lines is not a telling, and that is its only block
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

test('loose facts are flagged: a second measure, a list of numbers, news talk', () => {
  const facts: Fact[] = [
    fact('f1', 'BigCo offered to buy SmallCo for about $44.6 billion (US dollars), or $31 a share.', {tells: 'how'}),
    fact('f2', 'SmallCo told BigCo it wanted $37 a share.', {tells: 'how'}),
    fact('f3', "SmallCo's stock had not reached $37 a share since January 2006, according to a news report.", {status: 'attributed', tells: 'detail'}),
    fact('f4', 'The offer was 62 percent above the share price the day before.', {tells: 'detail'}),
    fact('f5', 'SmallCo was later sold for $4.48 billion (US dollars).', {tells: 'outcome'}),
  ];
  const loose: Line[] = [
    line('BigCo once offered almost forty-five billion dollars for SmallCo.', ['f1']),
    line('But that was already sixty-two percent over the stock price.', ['f4'], {mark: 'turn'}),
    line('So SmallCo asks for thirty-seven dollars a share.', ['f2']),
    line("And the stock hadn't been that high since 2006, one report said.", ['f3']),
    line('Six months later they sold for about four and a half billion dollars instead.', ['f5']),
  ];
  const by = (beats: Line[]) => new Map(check({idea: {seconds: 60}, facts, beats}).map((c) => [c.label, c]));
  const bad = by(loose);
  assert.match(bad.get('One thing is measured one way')!.detail, /Line 3/);
  assert.equal(bad.get('A few numbers, not a list of them')!.ok, false);
  assert.match(bad.get('Told, not reported')!.detail, /Line 4/);
  const told = by([loose[0], line('And they said no.', ['f1']), line('So they asked for even more.', ['f2'], {mark: 'turn'}), loose[4]]);
  for (const label of ['One thing is measured one way', 'A few numbers, not a list of them', 'Told, not reported']) assert.equal(told.get(label)!.ok, true, label);
  const parsed = parseScript('PLAN\nthe story: They wanted more, so they got nothing.\nmeasure: the total price in US dollars\nopening gives: hint\nSCRIPT\nA line. [f1]\nAnother. [f2]\nA third. [f5]', new Set(['f1', 'f2', 'f5']));
  assert.equal(parsed.plan?.story, 'They wanted more, so they got nothing.');
  assert.equal(parsed.plan?.measure, 'the total price in US dollars');
});

test('a number with a half in it is one number', () => {
  assert.deepEqual(numbersIn('forty-seven and a half billion'), [47.5e9]);
  assert.deepEqual(numbersIn('about four and a half billion dollars'), [4.5e9]);
  assert.deepEqual(numbersIn('four point five billion'), [4.5e9]);
  assert.deepEqual(numbersIn('an hour and a half'), []);
});

test('the four moves are read from the plan and checked', () => {
  const ids = new Set(FACTS.map((f) => f.id));
  const reply = (script: string) => `PLAN\nstakes: A small company is about to be worth billions, if the gold is there.\nthe story: They said they had gold, somebody drilled, and there was none.\nopening gives: hint\nquestion it leaves: Was the gold real?\nhead fake: You expect the partner to confirm it; f4\nmost ridiculous fact: f7\nlast line rests on: f7\nSCRIPT\n${script}`;
  const good = parseScript(reply('A penny stock was worth over six billion Canadian dollars. [f1, f2]\nThey said they had about seventy-one million ounces of gold. [f3]\nSo a partner drills to check. [f4]\n> And the holes "indicate insignificant amounts of gold." [f4]\n+ So where did the gold in the samples come from? [?]\nSomebody had added it to the rock. [f6]\n> Some of it reportedly came from jewelry. [f7]'), ids);
  assert.equal(good.plan?.fake, 'f4');
  assert.match(good.plan!.stakes!, /billions/);
  const by = (p: typeof good) => new Map(check({idea: {seconds: 30}, facts: FACTS, beats: p.beats, plan: p.plan}).map((c) => [c.label, c]));
  assert.equal(by(good).get('The head fake lands, and is followed by a re-hook')!.ok, true, by(good).get('The head fake lands, and is followed by a re-hook')!.detail);
  assert.equal(by(good).get('Something is at stake')!.ok, true);
  const flat = parseScript(reply('A penny stock was worth over six billion Canadian dollars. [f1, f2]\nThey said they had about seventy-one million ounces of gold. [f3]\nSo a partner drills to check. [f4]\n> And the holes "indicate insignificant amounts of gold." [f4]\nSomebody had added gold to the rock. [f6]\nAn audit found that out. [f6]\nSome of it reportedly came from jewelry. [f7]'), ids);
  assert.match(by(flat).get('The head fake lands, and is followed by a re-hook')!.detail, /Nothing re-hooks/);
  // A script planned before the four moves is not checked for them.
  assert.equal(check({idea: {seconds: 30}, facts: FACTS, beats: good.beats, plan: {gives: 'hint', question: '', worst: '', lastFact: ''}}).some((c) => c.label === 'Something is at stake'), false);
});

test('figures are written in digits', () => {
  const facts: Fact[] = [fact('f1', 'BigCo offered about $44.6 billion (US dollars) for SmallCo.'), fact('f2', 'Six months later SmallCo was sold for $4.48 billion (US dollars).'), fact('f3', 'At its peak Acme was worth over C$6 billion (Canadian dollars).')];
  const by = (beats: Line[]) => new Map(check({idea: {seconds: 30}, facts, beats}).map((c) => [c.label, c]));
  const digits = by([line('BigCo offered nearly $45 billion for SmallCo.', ['f1']), line('And one of them said no.', ['f1']), line('6 months later it sold for about $4.5 billion.', ['f2']), line('About a tenth of the offer.', ['f1', 'f2']), line('Acme was worth over C$6 billion.', ['f3'])]);
  assert.equal(digits.get('Figures are in digits')!.ok, true, digits.get('Figures are in digits')!.detail);
  assert.equal(digits.get('Numbers belong to the line')!.ok, true, digits.get('Numbers belong to the line')!.detail);
  assert.equal(digits.get('Money says its currency')!.ok, true, digits.get('Money says its currency')!.detail);
  const words = by([line('BigCo offered nearly forty-five billion dollars for SmallCo.', ['f1']), line('And they said no.', ['f1']), line('Six months later it sold for about four and a half billion.', ['f2'])]);
  assert.match(words.get('Figures are in digits')!.detail, /Line 1.*Line 3/);
});

test('a thin telling blocks filming: well under its length, or resting on too few facts', () => {
  // The same lines as a 60-second telling: half the words it needs, and six facts where seven are needed.
  const thin = failing(check({...script(GOOD), idea: {seconds: 60}}));
  assert.deepEqual(thin.map((c) => c.label), ['Long enough to tell the story', 'Enough happens']);
  assert.match(thin[0].detail, /against a budget of 140/);
  assert.match(thin[1].detail, /rests on 6 different facts.*at least 7/);
  assert.match(thin[1].detail, /Not used yet \(after: f5, f8\)/); // the rumour, f9, is never offered
  // Long enough, but one fact said over and over is a summary, not a story.
  const padded = [GOOD[0], ...Array.from({length: 14}, () => line('And they said they had about seventy-one million ounces of gold in there.', ['f3']))];
  assert.deepEqual(failing(check({...script(padded), idea: {seconds: 60}})).map((c) => c.label), ['Enough happens']);
  // A sheet with few facts on it does not ask for more facts than it has.
  const small = FACTS.slice(0, 6), few = GOOD.filter((b) => b.facts.every((id) => ['f1', 'f2', 'f3', 'f4'].includes(id)));
  assert.ok(!failing(check({idea: {seconds: 30}, facts: small, beats: [...few, ...few.slice(1, 4)]})).some((c) => c.label === 'Enough happens'));
});

test('a fall with no cause is flagged when the sheet knows the cause', () => {
  const facts = [...FACTS, fact('f10', 'A newspaper reported the samples had been tampered with, and the stock fell.', {tells: 'caught'})];
  const label = 'The fall has a cause';
  const found = (beats: Line[]) => check({...script(beats), facts}).find((c) => c.label === label);
  assert.equal(found(GOOD)?.ok, false);
  assert.match(found(GOOD)!.detail, /f10/);
  assert.equal(found([...GOOD.slice(0, 4), line('Then a newspaper says the samples were tampered with.', ['f10']), ...GOOD.slice(4)])?.ok, true);
  assert.equal(check(script(GOOD)).some((c) => c.label === label), false); // an older sheet with no such fact is left alone
});
