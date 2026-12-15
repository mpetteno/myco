/*
 * The small rules the Actual state page and a draft's History panel apply to
 * what is recorded: what the record dialog accepts, which changes the inspected
 * day allows, what a day puts in focus, and which completed work a draft shows.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const rules = await loadModule('tests/unit/records/record-rules-modules.ts', 'record-rules');

after(cleanupModules);

const t = rules.english;
const today = rules.dayKey();

const dayFromToday = (days) => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return rules.dayKey(date);
};

// The record dialog: completing work dated today, confirmed, with nothing else to check.
const submission = (values = {}) => ({
  action: 'done',
  details: { plannedDate: today, title: 'Water', notes: '' },
  confirmed: true,
  cut: false,
  recordDraft: false,
  fields: [],
  seedbedDone: false,
  ...values,
});

const batch = { cropKey: 'tomato', source: 'mixed', positions: ['0:0:0', '0:0:1', '0:0:2', '0:0:3'] };

const transplant = (values = {}) => ({
  batch,
  placed: true,
  positions: batch.positions,
  sourceSplit: false,
  homeGrown: 0,
  plannedHomeGrown: 0,
  sourcesConfirmed: false,
  ...values,
});

const errorOf = (values) => rules.checkSubmission(submission(values), t).error;

test('completed work that is not confirmed asks for the confirmation', () => {
  assert.equal(errorOf({ confirmed: false }), t('timeline.doneHelp'));
});

test('a green manure cut that is not confirmed asks to confirm the cut', () => {
  assert.equal(errorOf({ confirmed: false, cut: true }), t('greenManure.confirmCut'));
});

test('a field problem is shown before the missing confirmation', () => {
  assert.equal(
    errorOf({ confirmed: false, details: { plannedDate: today, title: ' ', notes: '' } }),
    t('validation.eventTitle'),
  );
});

test('work recorded as done, a correction and a recorded draft cannot be dated after today', () => {
  const tomorrow = { plannedDate: dayFromToday(1), title: 'Water', notes: '' };
  assert.equal(errorOf({ details: tomorrow }), t('timeline.workFutureDate'));
  assert.equal(errorOf({ action: 'correct', details: tomorrow }), t('timeline.workFutureDate'));
  assert.equal(errorOf({ details: tomorrow, recordDraft: true }), t('timeline.recordFutureDate'));
});

test('a copy with a title over the limit is refused', () => {
  const title = 'x'.repeat(rules.MAX_TITLE_LENGTH + 1);
  assert.equal(errorOf({ action: 'copy', details: { plannedDate: today, title, notes: '' } }), t('timeline.invalid'));
});

test('a transplant with no positions chosen is refused', () => {
  assert.equal(errorOf({ transplant: transplant({ positions: [] }) }), t('timeline.invalidTransplantPositions'));
});

test('a transplant from both sources cannot have more home-grown plants than positions', () => {
  const both = transplant({
    sourceSplit: true,
    positions: batch.positions.slice(0, 2),
    homeGrown: 3,
    sourcesConfirmed: true,
  });
  assert.equal(errorOf({ transplant: both }), t('timeline.confirmTransplantSources'));
});

test('a partial transplant from both sources needs its home-grown count confirmed', () => {
  const partial = { sourceSplit: true, positions: batch.positions.slice(0, 2), homeGrown: 1, plannedHomeGrown: 2 };
  assert.equal(errorOf({ transplant: transplant(partial) }), t('timeline.confirmTransplantSources'));
  assert.equal(errorOf({ transplant: transplant({ ...partial, sourcesConfirmed: true }) }), null);
});

test('a recorded transplant saves its positions in the batch order, with the home-grown count only when split', () => {
  const chosen = ['0:0:2', '0:0:0'];
  const split = rules.checkSubmission(
    submission({
      transplant: transplant({ positions: chosen, sourceSplit: true, homeGrown: 1, sourcesConfirmed: true }),
    }),
    t,
  );
  assert.deepEqual(split.actual, [
    { positions: ['0:0:0', '0:0:2'], actual: 2, lost: 0, discarded: 0, seedbedCount: 1 },
  ]);
  const single = rules.checkSubmission(submission({ transplant: transplant({ positions: chosen }) }), t);
  assert.equal('seedbedCount' in single.actual[0], false);
});

test(
  'a transplant whose loss fields are hidden saves no loss or discard',
  { todo: 'red: hidden seedbed loss counts are still sent (Stage 2)' },
  () => {
    const fields = [{ actual: '', lost: '2', discarded: '1' }];
    const purchased = transplant({ sourceSplit: true, homeGrown: 0, sourcesConfirmed: true });
    const checked = rules.checkSubmission(submission({ transplant: purchased, fields }), t);
    assert.deepEqual([checked.actual[0].lost, checked.actual[0].discarded], [0, 0]);
    const homeGrown = rules.checkSubmission(submission({ transplant: { ...purchased, homeGrown: 3 }, fields }), t);
    assert.deepEqual([homeGrown.actual[0].lost, homeGrown.actual[0].discarded], [2, 1]);
  },
);

test('seedbed work recorded with nothing sown is refused', () => {
  const fields = [{ actual: '0', lost: '0', discarded: '0' }];
  assert.equal(errorOf({ seedbedDone: true, fields }), t('seedbed.checkQuantities'));
});

test('seedbed work with a blank count is refused', () => {
  const fields = [
    { actual: '4', lost: '0', discarded: '0' },
    { actual: ' ', lost: '0', discarded: '0' },
  ];
  assert.equal(errorOf({ seedbedDone: true, fields }), t('seedbed.checkQuantities'));
});

test('a product amount that is not a number is refused', () => {
  assert.equal(errorOf({ productAmount: 'lots' }), t('ground.invalid'));
});

test('an accepted completion saves the dialog fields as the record and the amount as a number', () => {
  const checked = rules.checkSubmission(submission({ productAmount: '2.5' }), t);
  assert.deepEqual(checked, {
    error: null,
    event: { date: today, title: 'Water', notes: '' },
    actual: undefined,
    actualProductAmount: 2.5,
  });
});

// The inspected day: today's record of the current layout, with every handler offered.
const handlers = { onSaveComposters: () => {}, onPlantOutcome: () => {}, onNotes: () => {} };
const recordOn = (date, id = 'record-1') => ({ kind: 'recorded', date, event: { id, eventVersion: 1 } });

const scope = (values = {}) => ({
  loading: false,
  currentLayoutId: 'record-1',
  inBed: false,
  showingSeedbed: false,
  calendarOpen: false,
  calendarReviewing: false,
  seedbedError: false,
  ...handlers,
  ...values,
});

const access = (inspection, values) => rules.inspectionAccess(inspection, scope(values));

test("today's record of the current layout takes composter changes, plant outcomes and notes", () => {
  const offered = access(recordOn(today));
  assert.equal(offered.canRecordFill, true);
  assert.equal(offered.currentScene, true);
  assert.equal(offered.saveComposters, handlers.onSaveComposters);
  assert.equal(offered.recordOutcome, handlers.onPlantOutcome);
  assert.equal(offered.openNotes, handlers.onNotes);
});

test('an earlier day takes no changes and no notes', () => {
  const offered = access(recordOn(dayFromToday(-1)));
  assert.deepEqual(
    [
      offered.canRecordFill,
      offered.currentScene,
      offered.saveComposters,
      offered.recordOutcome,
      offered.openNotes,
      offered.seedbedNotes,
    ],
    [false, false, undefined, undefined, undefined, undefined],
  );
});

test('a record of today that is not the current layout takes no changes', () => {
  const offered = access(recordOn(today, 'record-0'));
  assert.equal(offered.currentScene, false);
  assert.equal(offered.saveComposters, undefined);
});

test('a garden with no record yet shows the current scene today, without fills or plant outcomes', () => {
  const offered = access({ kind: 'empty', date: today }, { currentLayoutId: undefined });
  assert.equal(offered.currentScene, true);
  assert.equal(offered.canRecordFill, false);
  assert.equal(offered.recordOutcome, undefined);
  assert.equal(offered.saveComposters, handlers.onSaveComposters);
});

test('while the day loads, it is not the current scene', () => {
  assert.equal(access(recordOn(today), { loading: true }).currentScene, false);
});

test('the open calendar hides composter changes, plant outcomes and garden notes, but not seedbed notes', () => {
  const offered = access(recordOn(today), { calendarOpen: true });
  assert.deepEqual(
    [offered.saveComposters, offered.recordOutcome, offered.openNotes],
    [undefined, undefined, undefined],
  );
  assert.equal(offered.seedbedNotes, handlers.onNotes);
});

test('a day under review from the calendar hides seedbed notes too', () => {
  const offered = access(recordOn(today), { calendarReviewing: true });
  assert.equal(offered.seedbedNotes, undefined);
  assert.equal(offered.openNotes, undefined);
});

test('composters are not changed from inside a bed or the seedbed', () => {
  assert.equal(access(recordOn(today), { inBed: true }).saveComposters, undefined);
  assert.equal(access(recordOn(today), { showingSeedbed: true }).saveComposters, undefined);
});

test('a seedbed that failed to load hides crop notes but keeps seedbed notes', () => {
  const offered = access(recordOn(today), { seedbedError: true });
  assert.equal(offered.cropNotes, undefined);
  assert.equal(offered.seedbedNotes, handlers.onNotes);
});

test("the sidebar's note button opens the seedbed's notes on the seedbed and the garden's elsewhere", () => {
  // With the calendar open, garden notes are closed and seedbed notes are not, so the two differ.
  assert.equal(access(recordOn(today), { calendarOpen: true, showingSeedbed: true }).openSidebarNote, handlers.onNotes);
  assert.equal(access(recordOn(today), { calendarOpen: true }).openSidebarNote, undefined);
});

// What an inspected day puts in focus.
const task = (values = {}) => ({ id: 'task-1', version: 2, activityType: 'care', areaId: 'area-a', ...values });

const outcomeRecord = (date, bedId = 'bed-a') => ({
  kind: 'recorded',
  date,
  event: { id: 'record-1', eventVersion: 3, bedId, plantOutcome: { areaId: 'area-b' } },
});

const focus = (inspection, values = {}) =>
  rules.inspectionFocus(inspection, { bedFocus: { id: 'bed-a', name: 'Bed A' }, calendarOpen: false, ...values });

test('a planned activity opens its area, keyed by its version, the area and the bed', () => {
  const inFocus = focus({ kind: 'planned', date: today, task: task() });
  assert.equal(inFocus.areaId, 'area-a');
  assert.equal(inFocus.bedKey, 'task-1:2:area-a:bed-a');
});

test('a recorded plant outcome on the bed in focus opens its area', () => {
  assert.equal(focus(outcomeRecord(today)).areaId, 'area-b');
});

test('a recorded plant outcome on another bed opens no area', () => {
  assert.equal(focus(outcomeRecord(today, 'bed-b')).areaId, undefined);
});

test("a plant outcome is under review on an earlier day or from the calendar, not on today's page", () => {
  assert.equal(focus(outcomeRecord(today)).reviewingOutcome, false);
  assert.equal(focus(outcomeRecord(dayFromToday(-1))).reviewingOutcome, true);
  assert.equal(focus(outcomeRecord(today), { calendarOpen: true }).reviewingOutcome, true);
});

test('only a planned seedbed sowing is a sowing plan', () => {
  const sowing = task({ activityType: 'seedbed_sowing' });
  assert.equal(focus({ kind: 'planned', date: today, task: sowing }).sowingPlan, sowing);
  assert.equal(focus({ kind: 'work', date: today, task: sowing }).sowingPlan, undefined);
});

test('a recorded day shows the seedbed change it made', () => {
  const events = [
    { id: 'seedbed-1', layoutEventId: 'record-0' },
    { id: 'seedbed-2', layoutEventId: 'record-1' },
  ];
  assert.equal(focus(outcomeRecord(today), { seedbedEvents: events }).transplant.id, 'seedbed-2');
});

test("only a planned transplant shows its batch, not a recorded one's", () => {
  const planned = task({ activityType: 'transplant', transplantBatch: batch });
  assert.equal(focus({ kind: 'planned', date: today, task: planned }).transplantPlan, batch);
  assert.equal(
    focus({ kind: 'recorded', date: today, event: { id: 'record-1', eventVersion: 1 }, task: planned }).transplantPlan,
    undefined,
  );
});

// Completed work in a draft's History panel, oldest first in the list given.
const work = (id, values = {}) => ({
  id,
  gardenId: 'garden-1',
  bedId: 'bed-a',
  title: id,
  notes: '',
  date: '2026-04-01',
  status: 'completed',
  activityType: 'care',
  ...values,
});

const shownWork = (entries, ...where) =>
  rules.completedDraftWork(entries, '2026-04-10', ...where).map((entry) => entry.id);

test('a draft shows completed work newest first', () => {
  assert.deepEqual(shownWork([work('first'), work('second')]), ['second', 'first']);
});

test('a draft leaves out work that is planned or dated after today', () => {
  assert.deepEqual(shownWork([work('planned', { status: 'planned' }), work('later', { date: '2026-04-11' })]), []);
});

test('a draft leaves out work removed from history and work whose record is only planned', () => {
  assert.deepEqual(
    shownWork([work('removed', { historyRemoved: true }), work('pending', { event: { status: 'planned' } })]),
    [],
  );
});

test('a draft leaves out seedbed-only work', () => {
  assert.deepEqual(shownWork([work('sown', { activityType: 'seedbed_sowing' })]), []);
});

test("a bed's history keeps its own work and garden-wide work, not another bed's", () => {
  const entries = [work('own'), work('garden', { bedId: undefined }), work('other', { bedId: 'bed-b' })];
  assert.deepEqual(shownWork(entries, 'bed-a'), ['garden', 'own']);
});

test("an area's history keeps only work on that area of that bed, from the task or the plant outcome", () => {
  const entries = [
    work('task', { task: { areaId: 'area-a' } }),
    work('outcome', { event: { status: 'completed', plantOutcome: { areaId: 'area-a' } } }),
    work('elsewhere', { task: { areaId: 'area-b' } }),
    work('garden', { bedId: undefined, task: { areaId: 'area-a' } }),
  ];
  assert.deepEqual(shownWork(entries, 'bed-a', 'area-a'), ['outcome', 'task']);
});
