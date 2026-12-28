import assert from 'node:assert/strict';
import {test} from 'node:test';
import {commonsCredit, namedFor, sameSubject} from './commons';

test('a searched article is taken only when it is plainly the subject', () => {
  assert.ok(sameSubject('Bre-X', 'Bre-X'));
  assert.ok(sameSubject('Gerald Ratner', 'Gerald Ratner (businessman)'));
  assert.ok(sameSubject('Ratners', 'Ratners Group'));
  assert.ok(!sameSubject('Michael de Guzman', 'Michael Jordan'));
  assert.ok(!sameSubject('the geologist', 'Geology'));
});

test('a free picture is credited to its maker, its licence and Wikimedia', () => {
  assert.equal(commonsCredit('<a href="//x">Jane Doe</a>', 'CC BY-SA 4.0'), 'Jane Doe · CC BY-SA 4.0 · Wikimedia Commons');
  assert.equal(commonsCredit('Unknown author', 'Public domain'), 'Public domain · Wikimedia Commons');
  assert.equal(commonsCredit(undefined, undefined), 'Wikimedia Commons');
});

test('a picture is taken for the subject only when its file name is mostly the subject', () => {
  assert.ok(namedFor('Pets.com sock puppet', 'File:Pets.com Sock Puppet (12935451763).jpg'));
  assert.ok(namedFor('Gerald Ratner', 'File:Gerald Ratner 2011.jpg'));
  assert.ok(!namedFor('Pets.com sock puppet', 'File:Petsdotcomlogo.png'));
  assert.ok(!namedFor('Pets.com sock puppet', 'File:SF From Marin Highlands3.jpg'));
  assert.ok(!namedFor('Gerald Ratner', 'File:Gerald Ford and Brett Ratner at a film premiere.jpg'));
});
