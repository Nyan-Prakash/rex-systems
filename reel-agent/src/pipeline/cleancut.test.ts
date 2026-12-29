import assert from 'node:assert/strict';
import {test} from 'node:test';
import {defaults} from '../config';
import {cutFromRemovals, planCut, proposeCut} from './cleancut';

const w = (text: string, startMs: number, endMs: number) => ({text, startMs, endMs});

test('removes fillers, long silences and failed takes', () => {
  const words = [
    w('So', 0, 200), w('um', 250, 500), w('today', 600, 900), w('we', 950, 1100),
    // failed take, then the same line again after a pause
    w('Here', 3000, 3200), w('is', 3250, 3350), w('the', 3400, 3500),
    w('Here', 5000, 5200), w('is', 5250, 5350), w('the', 5400, 5500), w('trick.', 5550, 6000),
  ];
  const cut = planCut(words, defaults, 8000);
  assert.equal(cut.removed.fillers, 1);
  assert.equal(cut.removed.retakeWords, 3);
  assert.deepEqual(cut.words.map((x) => x.text), ['So', 'today', 'we', 'Here', 'is', 'the', 'trick.']);
  assert.ok(cut.durationMs < 2500, `duration ${cut.durationMs}`);
  // words stay ordered and inside the new timeline
  cut.words.forEach((x, i) => {
    assert.ok(x.startMs >= 0 && x.endMs <= cut.durationMs + 1);
    if (i) assert.ok(x.startMs >= cut.words[i - 1].startMs);
  });
  // segments never overlap
  cut.segments.forEach((s, i) => i && assert.ok(s.startMs >= cut.segments[i - 1].endMs));
});

test('catches a mid-sentence restart and cuts in the detected pause', () => {
  const text = 'Ten years after that meeting bank\u2014 10 years after that meeting Blockbuster filed';
  // back-to-back word times, as whisper gives them
  const words = text.split(' ').map((t, i) => w(t, i * 300, (i + 1) * 300));
  const silences = [{startMs: 1750, endMs: 2500}];
  const cut = planCut(words, defaults, words.length * 300, silences);
  assert.equal(cut.words.map((x) => x.text).join(' '), '10 years after that meeting Blockbuster filed');
  assert.equal(cut.removed.retakeWords, 6);
  // the cut ends inside the pause, not at whisper's guess for the word start (1800)
  assert.ok(cut.segments[0].startMs >= 1750 && cut.segments[0].startMs <= 2500);
});

test('dash-marked false starts are dropped back to the sentence start', () => {
  const run = (text: string) => {
    const words = text.split(' ').map((t, i) => w(t, i * 300, (i + 1) * 300));
    return planCut(words, defaults, words.length * 300, []).words.map((x) => x.text).join(' ');
  };
  assert.equal(run('money fast. So the\u2014 so the founders fly'), 'money fast. so the founders fly');
  assert.equal(run('business. The one of\u2014 one of Netflix founders'), 'business. one of Netflix founders');
  assert.equal(run('Today, Netflix is worth a hundred\u2014 Today, Netflix is worth hundreds'), 'Today, Netflix is worth hundreds');
  // a dash with no repeat is left alone
  assert.equal(run('It was great\u2014 honestly the best one'), 'It was great honestly the best one');
});

test('a line abandoned a long way in, then started over, keeps only the last take', () => {
  const run = (text: string) => {
    const words = text.split(' ').map((t, i) => w(t, i * 300, (i + 1) * 300));
    return planCut(words, defaults, words.length * 300, []).words.map((x) => x.text).join(' ');
  };
  assert.equal(
    run("fires him. With his\u2014 with him gone, the company drops its name, and now it owns Kay, Zell's, and\u2014 With him gone, his company now owns Kay\u2014 With him gone, his company now owns Kay Jewelers. Pretty interesting."),
    'fires him. With him gone, his company now owns Kay Jewelers. Pretty interesting.',
  );
  // a long sentence that only shares its first word with what follows the dash is an aside, not a retake
  assert.equal(run('He told the board it was only a joke\u2014 he was wrong.'), 'He told the board it was only a joke he was wrong.');
  // the second try drops a word
  assert.equal(
    run('What a day. And then right before the results came out, their head geologist fell out of a\u2014 and right before the results came out, the geologist fell out of a helicopter.'),
    'What a day. and right before the results came out, the geologist fell out of a helicopter.',
  );
  // a few words given up on before a new sentence
  assert.equal(run('fell out of the helicopter. Extremely spic\u2014 The drilling found no gold.'), 'fell out of the helicopter. The drilling found no gold.');
  assert.equal(run('a gold mine with one problem\u2014 there was no gold.'), 'a gold mine with one problem there was no gold.');
  // a whole sentence said again further on than a few words
  assert.equal(
    run('The company blames its loss on the recession and on the speech he gave that day. The company blames its loss on the recession and his speech.'),
    'The company blames its loss on the recession and his speech.',
  );
});

test('an approved cut that changes nothing is the automatic cut, and a restored retake comes back', () => {
  const words = [
    w('So', 0, 200), w('um', 250, 500), w('today', 600, 900), w('we', 950, 1100),
    w('Here', 3000, 3200), w('is', 3250, 3350), w('the', 3400, 3500),
    w('Here', 5000, 5200), w('is', 5250, 5350), w('the', 5400, 5500), w('trick.', 5550, 6000),
  ];
  const auto = planCut(words, defaults, 8000);
  const proposal = proposeCut(words, defaults, 8000);
  assert.deepEqual(proposal.remove.map((r) => r.why).filter((y) => y !== 'silence'), ['filler', 'retake']);
  proposal.remove.forEach((r, i) => i && assert.ok(r.startMs >= proposal.remove[i - 1].endMs, 'removals overlap'));
  const same = cutFromRemovals(words, proposal.remove, defaults, 8000);
  assert.deepEqual(same.words.map((x) => x.text), auto.words.map((x) => x.text));
  assert.ok(Math.abs(same.durationMs - auto.durationMs) < 40, `${same.durationMs} vs ${auto.durationMs}`);
  // Keep the first take as well: its words are back, and the video is longer.
  const kept = cutFromRemovals(words, proposal.remove.filter((r) => r.why !== 'retake'), defaults, 8000);
  assert.deepEqual(kept.words.map((x) => x.text), ['So', 'today', 'we', 'Here', 'is', 'the', 'Here', 'is', 'the', 'trick.']);
  assert.ok(kept.durationMs > same.durationMs);
  // Cut a word by hand.
  const less = cutFromRemovals(words, [...proposal.remove, {startMs: 600, endMs: 950}], defaults, 8000);
  assert.deepEqual(less.words.map((x) => x.text), ['So', 'we', 'Here', 'is', 'the', 'trick.']);
});
