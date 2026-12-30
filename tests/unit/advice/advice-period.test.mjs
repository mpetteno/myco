/*
 * The two stretches of the year crop ideas are asked for: the months of each, the stretch a day
 * falls in, the one usually being planned, the four that are offered, and the day the advice of
 * a stretch is worked out on.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const model = await loadModule('src/domain/advice/advicePeriod.ts', 'advice-period');
after(cleanupModules);

const spring = (year) => ({ season: 'spring', year });
const autumn = (year) => ({ season: 'autumn', year });

test('spring to summer is February to June', () => {
  assert.deepEqual(model.monthsOf(spring(2027)), [2, 3, 4, 5, 6]);
});

test('autumn to winter is July to January, round the end of the year', () => {
  assert.deepEqual(model.monthsOf(autumn(2027)), [7, 8, 9, 10, 11, 12, 1]);
});

test('every month of the year is in one stretch alone', () => {
  const months = [...model.monthsOf(spring(2027)), ...model.monthsOf(autumn(2027))];
  assert.deepEqual(
    months.toSorted((a, b) => a - b),
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
  );
});

test('the key of a stretch names its season and its year', () => {
  assert.equal(model.periodKey(spring(2027)), 'spring:2027');
  assert.notEqual(model.periodKey(spring(2027)), model.periodKey(autumn(2027)));
  assert.notEqual(model.periodKey(spring(2027)), model.periodKey(spring(2028)));
});

test('a day from February to June falls in the spring of its year', () => {
  assert.deepEqual(model.periodOf('2027-02-01'), spring(2027));
  assert.deepEqual(model.periodOf('2027-04-15'), spring(2027));
  assert.deepEqual(model.periodOf('2027-06-30'), spring(2027));
});

test('a day from July to December falls in the autumn of its year', () => {
  assert.deepEqual(model.periodOf('2027-07-01'), autumn(2027));
  assert.deepEqual(model.periodOf('2027-12-31'), autumn(2027));
});

test('January ends the autumn of the year before', () => {
  assert.deepEqual(model.periodOf('2027-01-01'), autumn(2026));
  assert.deepEqual(model.periodOf('2027-01-31'), autumn(2026));
});

test('a day falls in a stretch that has its month', () => {
  for (const day of ['2027-01-15', '2027-02-01', '2027-06-30', '2027-07-01', '2027-12-31'])
    assert.ok(model.monthsOf(model.periodOf(day)).includes(Number(day.slice(5, 7))), day);
});

test('from January to March the spring of the year is being planned', () => {
  assert.deepEqual(model.comingPeriod('2027-01-01'), spring(2027));
  assert.deepEqual(model.comingPeriod('2027-03-31'), spring(2027));
});

test('from April to August the autumn of the year is being planned', () => {
  assert.deepEqual(model.comingPeriod('2027-04-01'), autumn(2027));
  assert.deepEqual(model.comingPeriod('2027-08-31'), autumn(2027));
});

test('from September on the spring of the next year is being planned', () => {
  assert.deepEqual(model.comingPeriod('2027-09-01'), spring(2028));
  assert.deepEqual(model.comingPeriod('2027-12-31'), spring(2028));
});

test('the stretch going on and the next three are offered', () => {
  assert.deepEqual(model.offeredPeriods('2027-03-10'), [spring(2027), autumn(2027), spring(2028), autumn(2028)]);
  assert.deepEqual(model.offeredPeriods('2027-12-29'), [autumn(2027), spring(2028), autumn(2028), spring(2029)]);
});

test('in January the stretches offered start with the autumn of the year before', () => {
  assert.deepEqual(model.offeredPeriods('2027-01-20'), [autumn(2026), spring(2027), autumn(2027), spring(2028)]);
});

test('the stretch being planned is one of those offered, on any day of the year', () => {
  for (const day of ['2027-01-01', '2027-03-31', '2027-04-01', '2027-08-31', '2027-09-01', '2027-12-31']) {
    const keys = model.offeredPeriods(day).map(model.periodKey);
    assert.ok(keys.includes(model.periodKey(model.comingPeriod(day))), day);
  }
});

test('the advice of a stretch to come is worked out on its first day', () => {
  assert.equal(model.adviceDay(spring(2028), '2027-12-29'), '2028-02-01');
  assert.equal(model.adviceDay(autumn(2027), '2027-06-30'), '2027-07-01');
});

test('the advice of a stretch that has begun is worked out today', () => {
  assert.equal(model.adviceDay(spring(2027), '2027-02-01'), '2027-02-01');
  assert.equal(model.adviceDay(spring(2027), '2027-03-10'), '2027-03-10');
  assert.equal(
    model.adviceDay(autumn(2026), '2027-01-20'),
    '2027-01-20',
    'January of the next year is still the autumn',
  );
});

test('the advice of a stretch that is over is worked out today', () => {
  assert.equal(model.adviceDay(spring(2027), '2027-08-01'), '2027-08-01');
});

test('the first day of a stretch of an early year is written as a day', () => {
  assert.equal(model.adviceDay(autumn(987), '0001-01-01'), '0987-07-01');
});
