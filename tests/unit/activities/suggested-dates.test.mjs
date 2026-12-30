/*
 * The dates given all at once to the activities of a plan: the cut a sowing carries, the day given by hand
 * since, and the activities that get none.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { datesKept, hasSuggestedDates, rowsWithDates, rowsWithoutDates, suggestedDates } = await loadModule(
  'src/domain/activities/suggestedDates.ts',
  'suggested-dates',
);

after(cleanupModules);

const garden = { id: 'garden', version: 3, name: 'Garden', dimensions: { widthCm: 500, lengthCm: 300 }, beds: [] };

const row = (id, details = {}) => ({
  id,
  activityType: 'other',
  bedId: '',
  title: id,
  notes: '',
  plannedDate: '',
  ...details,
});

const sowing = row('sowing', {
  activityType: 'planting',
  plannedDate: '2026-04-10',
  greenManureDraft: { profile: 'autumn', cutDate: '', cutDetails: {} },
});

const input = (rows) => ({
  source: { draftId: 'draft', version: 3, title: 'Spring', garden },
  review: { base: { beds: [] }, related: [], transplantReservations: [], proposals: [], recorded: false },
  proposals: [],
  garden,
  seedbedChanges: new Map(),
  rows,
  references: { data: null, loaded: false },
  transplantOptions: [],
  today: '2026-04-01',
  language: { t: (key) => key, locale: 'en', display: { crop: (crop) => crop.name } },
});

// Every activity asks for a day.
const none = new Set();

test('the cut of a dated sowing gets the day suggested for it, kept with its sowing', () => {
  const rows = [sowing, row('other')];
  const dates = suggestedDates(input(rows), none);
  assert.deepEqual([...dates.keys()], ['sowing-cut'], 'an activity without a suggestion gets none');
  const [dated, other] = rowsWithDates(rows, dates);
  assert.equal(dated.greenManureDraft.cutDate, dates.get('sowing-cut'));
  assert.ok(dated.greenManureDraft.cutDate > '2026-04-10');
  assert.equal(dated.plannedDate, '2026-04-10');
  assert.equal(other, rows[1]);
  assert.equal(datesKept([dated, other], dates), 1);
  assert.deepEqual(rowsWithoutDates([dated, other], dates), rows);
});

test('a day chosen by hand since stays when the others are taken away', () => {
  const dates = new Map([
    ['first', '2026-04-10'],
    ['second', '2026-04-12'],
    ['gone', '2026-04-14'],
  ]);
  const rows = [row('first', { plannedDate: '2026-04-10' }), row('second', { plannedDate: '2026-05-01' })];
  assert.equal(datesKept(rows, dates), 1);
  assert.deepEqual(
    rowsWithoutDates(rows, dates).map(({ plannedDate }) => plannedDate),
    ['', '2026-05-01'],
  );
});

// What the plan shows of one undated activity, with a day suggested for it.
const shown = (undated, details = {}) => ({
  rowsWithCuts: [undated],
  timingFor: () => ({ suggestedDay: '2026-04-10' }),
  cardForItem: new Map(),
  sowingCardForItem: new Map(),
  positionPlans: new Map(),
  ...details,
});

test('a day another sowing of the card has is not given twice', () => {
  const undated = row('undated', { activityType: 'seedbed_sowing' });
  const beside = (plannedDate) => {
    const items = [
      { id: 'undated', kind: 'draft', row: undated },
      { id: 'dated', kind: 'draft', row: row('dated', { plannedDate }) },
    ];
    return shown(undated, { sowingCardForItem: new Map([['undated', { id: 'card', items }]]) });
  };
  assert.equal(hasSuggestedDates(beside('2026-04-10'), none), false);
  assert.equal(hasSuggestedDates(beside('2026-04-11'), none), true);
});

test('a transplant gets a day only once it has plants', () => {
  const undated = row('undated', { activityType: 'transplant' });
  const planting = (positions) =>
    shown(undated, { positionPlans: new Map([['undated', { batch: { positions }, available: [] }]]) });
  assert.equal(hasSuggestedDates(shown(undated), none), false);
  assert.equal(hasSuggestedDates(planting([]), none), false);
  assert.equal(hasSuggestedDates(planting(['1']), none), true);
});

test('a day of a cancelled sowing is free', () => {
  const undated = row('undated', { activityType: 'seedbed_sowing' });
  const items = [
    { id: 'undated', kind: 'draft', row: undated },
    { id: 'gone', kind: 'cancelled', activity: { date: '2026-04-10' } },
  ];
  const view = shown(undated, { sowingCardForItem: new Map([['undated', { id: 'card', items }]]) });
  assert.equal(hasSuggestedDates(view, none), true);
});

test('a dressing with nothing to spread gets no day', () => {
  const view = shown(row('dressing', { activityType: 'care' }));
  assert.equal(hasSuggestedDates(view, none), true);
  assert.equal(hasSuggestedDates(view, new Set(['dressing'])), false);
});
