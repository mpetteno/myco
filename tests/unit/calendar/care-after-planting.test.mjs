/*
 * The care a planting will ask for, before it is done: each care rule its crops follow, on the
 * first day it comes once they are planted on a given day, and the advice they follow.
 * See docs/activities.md, "Care after planting".
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { careRule } from '../../support/fixtures/care.mjs';
import { snapshot } from '../../support/fixtures/planting.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { careAfterPlanting } = await loadModule('tests/support/modules/planting-day-care.ts', 'care-after-planting');
after(cleanupModules);

const rule = (id, owner, values = {}) => careRule({ id, name: id, ...owner, ...values });

// Another crop of the same family, and one cultivar of it.
const other = { ...snapshot, id: 'other', name: 'Other' };
const early = { ...other, cultivarId: 'early', cultivarName: 'Early', cultivarVersion: 1 };

const references = (...rules) => ({
  care_rules: rules,
  plantCatalogue: {
    families: [],
    rules: [],
    crops: [snapshot, other].map(({ id, familyId }) => ({ id, familyId })),
  },
});

const ofFamily = { family_id: snapshot.familyId };
const ofCrop = { crop_id: snapshot.id };
const day = '2026-04-15';

const toCome = (crops, tables, planted = day) =>
  careAfterPlanting(crops, planted, tables).toCome.map(({ rule: { id }, crops: found, date }) => [
    id,
    date,
    found.map((crop) => crop.cultivarId ?? crop.id),
  ]);

const advice = (crops, tables) =>
  careAfterPlanting(crops, day, tables).advice.map(({ rule: { id }, crops: found }) => [
    id,
    found.map((crop) => crop.cultivarId ?? crop.id),
  ]);

test('each care comes on its first day from the planting day, by day, then by kind and name', () => {
  const tables = references(
    rule('stake', ofFamily, { start_days: 15 }),
    rule('pinch', ofFamily, { start_days: 15, repeat_days: 7 }),
    rule('copper', ofFamily, { kind: 'treatment', start_days: 15, repeat_days: 15 }),
    rule('feed', ofFamily, { kind: 'feeding', start_days: 21, repeat_days: 21 }),
    // Without a first day, a care that repeats comes one interval after planting.
    rule('weed', ofFamily, { repeat_days: 10 }),
    // The care of the planting day is a line of the planting work.
    rule('net', ofFamily, { kind: 'protection', start_days: 0 }),
  );
  assert.deepEqual(toCome([snapshot], tables), [
    ['weed', '2026-04-25', [snapshot.id]],
    ['copper', '2026-04-30', [snapshot.id]],
    ['pinch', '2026-04-30', [snapshot.id]],
    ['stake', '2026-04-30', [snapshot.id]],
    ['feed', '2026-05-06', [snapshot.id]],
  ]);
  // The days follow the planting day.
  assert.deepEqual(
    toCome([snapshot], tables, '2026-05-01').map(([, date]) => date),
    ['2026-05-11', '2026-05-16', '2026-05-16', '2026-05-16', '2026-05-22'],
  );
});

// Care with a season, most of it in summer.
const summer = { start_month: 7, end_month: 8 };

const seasonal = references(
  rule('shade', ofFamily, { kind: 'protection', ...summer }),
  rule('summer-feed', ofFamily, { kind: 'feeding', start_days: 7, repeat_days: 7, ...summer }),
  rule('fleece-off', ofFamily, { kind: 'protection', start_days: 10, start_month: 4, end_month: 9 }),
  rule('frost', ofFamily, { kind: 'protection', start_days: 10, start_month: 11, end_month: 2 }),
  // Planted in April, its last day is before its season starts.
  rule('early-feed', ofFamily, { kind: 'feeding', start_days: 7, repeat_days: 7, end_days: 30, ...summer }),
);

test('a season moves a care to its first day in season, and leaves out a care by days that falls outside it', () => {
  assert.deepEqual(toCome([snapshot], seasonal), [
    ['fleece-off', '2026-04-25', [snapshot.id]],
    ['summer-feed', '2026-07-01', [snapshot.id]],
    ['shade', '2026-07-01', [snapshot.id]],
  ]);
});

test('planted in the season, the care of the season is asked from the planting day', () => {
  assert.deepEqual(toCome([snapshot], seasonal, '2026-07-10'), [
    ['shade', '2026-07-10', [snapshot.id]],
    ['early-feed', '2026-07-17', [snapshot.id]],
    ['summer-feed', '2026-07-17', [snapshot.id]],
    ['fleece-off', '2026-07-20', [snapshot.id]],
  ]);
});

test('each crop follows the care as it has it: its own version, or none where it left it out', () => {
  const tables = references(
    rule('hoe', ofFamily, { start_days: 20 }),
    rule('hoe-late', { crop_id: 'other' }, { replaces_id: 'hoe', start_days: 30 }),
    rule('hoe-off', { cultivar_id: 'early' }, { replaces_id: 'hoe', applies: false }),
    rule('thin', ofCrop, { start_days: 12 }),
  );
  assert.deepEqual(toCome([snapshot, other, early], tables), [
    ['thin', '2026-04-27', [snapshot.id]],
    ['hoe', '2026-05-05', [snapshot.id]],
    ['hoe-late', '2026-05-15', ['other']],
  ]);
});

test('care without days or season is the advice of the planting, by kind and name', () => {
  const tables = references(
    rule('water', ofFamily, { notes: 'At the foot of the plant.' }),
    rule('shelter', ofCrop, { kind: 'protection' }),
    rule('mulch', ofFamily),
    rule('mulch-off', ofCrop, { replaces_id: 'mulch', applies: false }),
    rule('hoe', ofFamily, { start_days: 20 }),
  );
  assert.deepEqual(advice([snapshot, other], tables), [
    ['shelter', [snapshot.id]],
    ['mulch', ['other']],
    ['water', [snapshot.id, 'other']],
  ]);
  assert.deepEqual(toCome([snapshot, other], tables), [['hoe', '2026-05-05', [snapshot.id, 'other']]]);
});

test('nothing is asked of no crop, or until the catalogue is read', () => {
  const tables = references(rule('hoe', ofFamily, { start_days: 20 }), rule('water', ofFamily));
  assert.deepEqual(careAfterPlanting([], day, tables), { toCome: [], advice: [] });
  assert.deepEqual(careAfterPlanting([snapshot], day, null), { toCome: [], advice: [] });
});

test('of a care done in two the planting says what comes: its second step, or its first with the day of both', () => {
  const tables = references(
    rule('cover', ofFamily, { kind: 'protection', start_days: 0, then_name: 'Take it off', then_days: 10 }),
    rule('net', ofFamily, { start_month: 7, end_month: 8, then_name: 'Take the net down', then_days: null }),
  );
  assert.deepEqual(
    careAfterPlanting([snapshot], day, tables).toCome.map(({ rule: { id }, step, date, secondDate }) => [
      id,
      step,
      date,
      secondDate,
    ]),
    [
      ['cover', 2, '2026-04-25', undefined],
      ['net', 1, '2026-07-01', '2026-08-31'],
    ],
  );
});
