/*
 * When a care rule next asks for its care, for one crop in one area: from its days after
 * planting, its season, the last day it was dealt with, and today.
 * See docs/activities.md, "Care after planting".
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { careDayAfter, careThenDay, isCareAdvice, isPlantingDayCare, nextCareDay, plantingDayThenDay } =
  await loadModule('tests/support/modules/care.ts', 'care-occurrence');

after(cleanupModules);

const timing = (values = {}) => ({
  start_days: null,
  repeat_days: null,
  end_days: null,
  start_month: null,
  end_month: null,
  ...values,
});

const planted = '2026-05-01';
const next = (rule, history) => nextCareDay(timing(rule), history);

test('a rule without days or season is advice', () => {
  assert.equal(isCareAdvice(timing()), true);
  assert.equal(isCareAdvice(timing({ end_days: 60 })), true);
  assert.equal(isCareAdvice(timing({ repeat_days: 30 })), false);
  assert.equal(isCareAdvice(timing({ start_month: 4, end_month: 6 })), false);
  assert.equal(next({}, { today: '2026-06-01', planted }), undefined);
});

test('a rule for the planting day alone belongs to the planting', () => {
  assert.equal(isPlantingDayCare(timing({ start_days: 0 })), true);
  assert.equal(isPlantingDayCare(timing({ start_days: 0, repeat_days: 14 })), false);
  assert.equal(isPlantingDayCare(timing({ start_days: 1 })), false);
  assert.equal(next({ start_days: 0 }, { today: planted, planted }), undefined);
  // One that repeats from the planting day is asked for on that day.
  assert.equal(next({ start_days: 0, repeat_days: 14 }, { today: planted, planted }), planted);
});

test('a care asked once by its days comes on its day and stays for two weeks', () => {
  const rule = { start_days: 30 };
  assert.equal(next(rule, { today: '2026-05-20', planted }), '2026-05-31');
  assert.equal(next(rule, { today: '2026-05-31', planted }), '2026-05-31');
  assert.equal(next(rule, { today: '2026-06-14', planted }), '2026-05-31');
  assert.equal(next(rule, { today: '2026-06-15', planted }), undefined);
  // Dealt with on any day since the planting, it is not asked again.
  assert.equal(next(rule, { today: '2026-06-01', planted, handled: '2026-05-28' }), undefined);
  // Without a planting day there is nothing to count from.
  assert.equal(next(rule, { today: '2026-06-01' }), undefined);
});

test('a care that repeats comes back its interval after the last time, never before its first day', () => {
  const rule = { start_days: 20, repeat_days: 14 };
  assert.equal(next(rule, { today: '2026-05-10', planted }), '2026-05-21');
  // Never dealt with, it stays due from its first day however long ago that was.
  assert.equal(next(rule, { today: '2026-08-01', planted }), '2026-05-21');
  assert.equal(next(rule, { today: '2026-06-01', planted, handled: '2026-05-25' }), '2026-06-08');
  assert.equal(next(rule, { today: '2026-05-10', planted, handled: '2026-05-03' }), '2026-05-21');
  // A skip may count for a day to come.
  assert.equal(next(rule, { today: '2026-06-10', planted, handled: '2026-06-20' }), '2026-07-04');
  assert.equal(next(rule, { today: '2026-06-01' }), undefined);
});

test('a care with an interval alone first comes one interval after planting', () => {
  const rule = { repeat_days: 30 };
  assert.equal(next(rule, { today: '2026-05-02', planted }), '2026-05-31');
  assert.equal(next(rule, { today: '2026-07-01', planted, handled: '2026-06-02' }), '2026-07-02');
  assert.equal(next(rule, { today: '2026-07-01' }), undefined);
});

test('nothing is asked after the last day of a rule', () => {
  const rule = { start_days: 20, repeat_days: 14, end_days: 60 };
  assert.equal(next(rule, { today: '2026-06-30', planted }), '2026-05-21');
  assert.equal(next(rule, { today: '2026-07-01', planted }), undefined);
  assert.equal(next(rule, { today: '2026-06-12', planted, handled: '2026-06-10' }), '2026-06-24');
  // The next time would fall after the last day.
  assert.equal(next(rule, { today: '2026-06-21', planted, handled: '2026-06-20' }), undefined);
  // The last day itself still counts.
  assert.equal(next(rule, { today: '2026-06-17', planted, handled: '2026-06-16' }), '2026-06-30');
});

test('a care asked once in its season is due for the whole season, and again the next one', () => {
  const rule = { start_month: 4, end_month: 6 };
  assert.equal(next(rule, { today: '2026-02-10' }), '2026-04-01');
  assert.equal(next(rule, { today: '2026-05-10' }), '2026-04-01');
  assert.equal(next(rule, { today: '2026-06-30' }), '2026-04-01');
  assert.equal(next(rule, { today: '2026-08-01' }), '2027-04-01');
});

test('a care of a season dealt with this season, or a little before it began, is not asked again', () => {
  const rule = { start_month: 4, end_month: 6 };
  assert.equal(next(rule, { today: '2026-05-10', handled: '2026-04-20' }), undefined);
  assert.equal(next(rule, { today: '2026-05-10', handled: '2026-03-20' }), undefined);
  // Last season's care does not count.
  assert.equal(next(rule, { today: '2026-05-10', handled: '2026-03-17' }), '2026-04-01');
  assert.equal(next(rule, { today: '2026-05-10', handled: '2025-05-01' }), '2026-04-01');
});

test('a crop planted in the season of a care is asked from its planting day, one planted after it the next season', () => {
  const rule = { start_month: 4, end_month: 6 };
  assert.equal(next(rule, { today: '2026-05-10', planted: '2026-05-05' }), '2026-05-05');
  assert.equal(next(rule, { today: '2026-07-20', planted: '2026-07-10' }), '2027-04-01');
});

test('a season may run over the new year', () => {
  const rule = { start_month: 11, end_month: 2 };
  assert.equal(next(rule, { today: '2026-06-01' }), '2026-11-01');
  assert.equal(next(rule, { today: '2026-12-28' }), '2026-11-01');
  assert.equal(next(rule, { today: '2027-01-15' }), '2026-11-01');
  assert.equal(next(rule, { today: '2027-02-28' }), '2026-11-01');
  assert.equal(next(rule, { today: '2027-03-01' }), '2027-11-01');
  assert.equal(next(rule, { today: '2027-01-15', handled: '2026-12-01' }), undefined);
});

test('a care that repeats in a season waits for the season', () => {
  const rule = { start_month: 5, end_month: 9, repeat_days: 14 };
  assert.equal(next(rule, { today: '2026-03-01' }), '2026-05-01');
  assert.equal(next(rule, { today: '2026-06-10' }), '2026-05-01');
  assert.equal(next(rule, { today: '2026-06-10', handled: '2026-06-05' }), '2026-06-19');
  assert.equal(next(rule, { today: '2026-09-26', handled: '2026-09-25' }), '2027-05-01');
  assert.equal(next(rule, { today: '2026-10-15', handled: '2026-09-25' }), '2027-05-01');
  // Planted in the season, it starts from the planting day.
  assert.equal(next(rule, { today: '2026-06-10', planted: '2026-06-03' }), '2026-06-03');
});

test('days after planting and a season together: the day must fall in the season', () => {
  const once = { start_days: 30, start_month: 4, end_month: 6 };
  assert.equal(next(once, { today: '2026-05-01', planted: '2026-04-10' }), '2026-05-10');
  assert.equal(next(once, { today: '2026-08-20', planted: '2026-08-01' }), undefined);

  const repeated = { start_days: 10, repeat_days: 10, start_month: 5, end_month: 9 };
  assert.equal(next(repeated, { today: '2026-04-15', planted: '2026-04-10' }), '2026-05-01');
  assert.equal(next(repeated, { today: '2026-06-15', planted: '2026-06-01' }), '2026-06-11');
});

test('a care that repeats comes again its interval after the day it was done, in its season', () => {
  assert.equal(careDayAfter(timing({ repeat_days: 14 }), '2026-06-10'), '2026-06-24');
  assert.equal(careDayAfter(timing({ start_days: 20, repeat_days: 30, end_days: 60 }), '2026-06-10'), '2026-07-10');
  const seasonal = timing({ repeat_days: 14, start_month: 5, end_month: 9 });
  assert.equal(careDayAfter(seasonal, '2026-06-10'), '2026-06-24');
  assert.equal(careDayAfter(seasonal, '2026-09-25'), '2027-05-01');
  // Care asked once has no next time.
  assert.equal(careDayAfter(timing({ start_days: 30 }), '2026-06-10'), undefined);
  assert.equal(careDayAfter(timing({ start_month: 4, end_month: 6 }), '2026-05-10'), undefined);
});

test('the second step of a care comes its days after the first, or as its season ends', () => {
  assert.equal(careThenDay(timing({ then_days: 10 }), '2026-06-05'), '2026-06-15');
  const summer = timing({ start_month: 7, end_month: 8, then_days: null });
  assert.equal(careThenDay(summer, '2026-07-10'), '2026-08-31');
  // A first done before the season ends with that season, one done after it with the next.
  assert.equal(careThenDay(summer, '2026-05-20'), '2026-08-31');
  assert.equal(careThenDay(summer, '2026-09-02'), '2027-08-31');
  const winter = timing({ start_month: 11, end_month: 2, then_days: null });
  assert.equal(careThenDay(winter, '2026-12-01'), '2027-02-28');
});

test('after care of the planting day the second step is asked from the planting, for two weeks', () => {
  const rule = timing({ start_days: 0, then_days: 10 });
  const asked = (history) => plantingDayThenDay(rule, { planted, ...history });
  assert.equal(asked({ today: '2026-05-02' }), '2026-05-11');
  assert.equal(asked({ today: '2026-05-25' }), '2026-05-11');
  assert.equal(asked({ today: '2026-05-26' }), undefined);
  assert.equal(asked({ today: '2026-05-02', handled: '2026-05-02' }), undefined);
  assert.equal(plantingDayThenDay(rule, { today: '2026-05-02' }), undefined);
  // A care with a season is not laid on a planting outside it, so nothing is to take off.
  const spring = timing({ start_days: 0, then_days: 10, start_month: 3, end_month: 4 });
  assert.equal(plantingDayThenDay(spring, { today: planted, planted }), undefined);
});
