/*
 * What a reload of the plan keeps: only the fields typed here, on the rows as they are now.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { typedPlan, withTypedEdits } = await loadModule('src/features/planning/utils/keptEdits.ts', 'kept-edits');
const { activityKey } = await loadModule('src/domain/activities/activityProposals.ts', 'kept-edits-keys');
after(cleanupModules);

const garden = { id: 'garden', version: 3, beds: [{ id: 'bed', name: 'Herbs', areas: [] }] };

const source = { draftId: 'draft', version: 3, title: 'Spring', garden };

const row = (id, details = {}) => ({
  id,
  activityType: 'care',
  bedId: '',
  title: id,
  notes: '',
  plannedDate: '',
  workItems: [],
  ...details,
});

const proposal = (type, bedId = 'bed') => ({ type, bedId });

// Of the saved rows, those without a proposal are the ones the draft has as added by hand.
const typedIn = (rows, savedRows, activityFocus) =>
  typedPlan({ rows, savedRows, storedManualRows: savedRows.filter((row) => !row.proposal), activityFocus });

const reload = (typed, saved, read) => withTypedEdits(read, typedIn(typed, saved), source);

test('nothing typed keeps the rows as they were read', () => {
  const saved = [row('a', { proposal: proposal('care') }), row('b')];
  const read = [row('c', { proposal: proposal('care'), notes: 'Theirs' })];
  const rows = reload(saved, saved, read);
  assert.deepEqual(rows, read);
  assert.equal(rows[0], read[0], 'an untouched row stays the same object');
});

test('a row of a proposal is found again under another id, and takes only the fields typed here', () => {
  const saved = [row('a', { proposal: proposal('care'), plannedDate: '2027-04-01' })];
  const typed = [{ ...saved[0], notes: 'Mine' }];
  const read = [row('z', { proposal: proposal('care'), plannedDate: '2027-05-05', title: 'Theirs' })];
  assert.deepEqual(reload(typed, saved, read), [{ ...read[0], notes: 'Mine' }]);
});

test('a date cleared here stays cleared', () => {
  const saved = [
    row('a', { proposal: proposal('care'), plannedDate: '2027-04-01', transplantBatch: { positions: ['1'] } }),
  ];
  const typed = [{ ...saved[0], plannedDate: '', transplantBatch: undefined }];
  const [kept] = reload(typed, saved, saved);
  assert.deepEqual([kept.plannedDate, kept.transplantBatch], ['', undefined]);
});

test('a row added by hand comes along while its place exists, and the row of a proposal gone does not', () => {
  const answered = row('a', { proposal: proposal('mulch') });
  const typed = [{ ...answered, notes: 'Mine' }, row('added', { bedId: 'bed' }), row('nowhere', { bedId: 'gone' })];
  assert.deepEqual(
    reload(typed, [answered], []).map((item) => item.id),
    ['added'],
  );
});

test('a row the draft had and has no more stays away, whatever was typed in it', () => {
  const saved = [row('a', { bedId: 'bed' })];
  assert.deepEqual(reload([{ ...saved[0], notes: 'Mine' }], saved, []), []);
});

test('a row added by hand and changed by both keeps what each typed', () => {
  const saved = [row('a', { bedId: 'bed' })];
  const typed = [{ ...saved[0], title: 'Mine' }];
  const [kept] = reload(typed, saved, [{ ...saved[0], notes: 'Theirs' }]);
  assert.deepEqual([kept.id, kept.title, kept.notes], ['a', 'Mine', 'Theirs']);
});

test('the plan stays on the activity it was opened for only while nothing else was typed', () => {
  const saved = [row('a', { proposal: proposal('care') }), row('b', { proposal: proposal('mulch') })];
  const focus = activityKey(proposal('care'));
  const edited = (index) => saved.map((item, at) => (at === index ? { ...item, notes: 'Mine' } : item));
  assert.equal(typedIn(edited(0), saved, focus).activityFocus, focus);
  assert.equal(typedIn(edited(1), saved, focus).activityFocus, undefined);
});
