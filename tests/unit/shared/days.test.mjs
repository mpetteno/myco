/*
 * Days as the app keeps them ('YYYY-MM-DD'): the first and the last one, adding days and years,
 * the first day of a month, the week and the weekend a day is in, and how a person reads a day in
 * English and Italian.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const days = await loadModule('src/shared/units/days.ts', 'days');
after(cleanupModules);

test('the first day is the first one a day can be read from', () => {
  assert.equal(days.FIRST_DAY, '0001-01-01');
  assert.ok(days.parseDay(days.FIRST_DAY));
  assert.equal(days.parseDay('0000-12-31'), null);
});

test('the first and the last month are those of the first and the last day', () => {
  assert.equal(days.FIRST_MONTH, days.monthOf(days.FIRST_DAY));
  assert.equal(days.LAST_MONTH, days.monthOf(days.LAST_DAY));
});

test('a month runs from its 1st to its last day, whatever its length', () => {
  assert.deepEqual(days.monthBounds('2026-01'), { from: '2026-01-01', to: '2026-01-31' });
  assert.deepEqual(days.monthBounds('2026-02'), { from: '2026-02-01', to: '2026-02-28' });
  assert.deepEqual(days.monthBounds('2024-02'), { from: '2024-02-01', to: '2024-02-29' });
  assert.deepEqual(days.monthBounds('2026-04'), { from: '2026-04-01', to: '2026-04-30' });
  assert.deepEqual(days.monthBounds('9999-12'), { from: '9999-12-01', to: '9999-12-31' });
  assert.equal(days.monthBounds('2026-13'), null);
  assert.equal(days.monthBounds(''), null);
});

test('the month and day of a day sort within a year as the days do', () => {
  assert.equal(days.monthDayOf('2026-03-21'), '03-21');
  assert.ok(days.monthDayOf('2027-01-05') < days.monthDayOf('2026-12-21'));
});

test('adding days crosses months and leap days', () => {
  assert.equal(days.addDays('2026-02-28', 1), '2026-03-01');
  assert.equal(days.addDays('2024-02-28', 1), '2024-02-29');
  assert.equal(days.addDays('2026-01-01', -1), '2025-12-31');
  assert.equal(days.addDays('2026-05-10', 0), '2026-05-10');
  assert.equal(days.addDays('2026-05-10', 365), '2027-05-10');
});

test('adding days stops at the first and the last day', () => {
  assert.equal(days.addDays('0001-01-02', -1), '0001-01-01');
  assert.equal(days.addDays('0001-01-01', -1), null);
  assert.equal(days.addDays('9999-12-30', 1), '9999-12-31');
  assert.equal(days.addDays('9999-12-31', 1), null);
  // Further than a date can hold: no day, and no error.
  assert.equal(days.addDays('2026-05-10', 1e12), null);
  assert.equal(days.addDays('2026-05-10', -1e12), null);
});

test('adding days to text that is not a day gives nothing', () => {
  assert.equal(days.addDays('2026-02-30', 1), null);
  assert.equal(days.addDays('2026-5-1', 1), null);
  assert.equal(days.addDays('', 1), null);
});

test('an end some days later is that day, as adding days gives it', () => {
  assert.equal(days.addDaysOrLast('2026-02-28', 1), '2026-03-01');
  assert.equal(days.addDaysOrLast('2026-01-01', -1), '2025-12-31');
});

test('an end past the last day is the last day, which stands for no end', () => {
  assert.equal(days.addDaysOrLast('9999-12-31', 1), days.LAST_DAY);
  assert.equal(days.addDaysOrLast('9999-12-01', 63), days.LAST_DAY);
});

test('a year after 29 February is 1 March, as the text compared before', () => {
  assert.equal(days.shiftYears('2024-02-29', 1), '2025-03-01');
  assert.equal(days.shiftYears('2024-02-29', -3), '2021-03-01');
  assert.equal(days.shiftYears('2024-02-29', 4), '2028-02-29');
  assert.equal(days.shiftYears('2024-02-28', 1), '2025-02-28');
  assert.equal(days.shiftYears('2026-05-10', -3), '2023-05-10');
  // Every result is a day the app can read.
  for (const years of [-4, -1, 1, 2, 3, 4, 76]) assert.ok(days.parseDay(days.shiftYears('2024-02-29', years)));
});

test('the first day of a month is written from the numbers of its year and month', () => {
  assert.equal(days.firstDayOfMonth(2026, 3), '2026-03-01');
  assert.equal(days.firstDayOfMonth(2026, 12), '2026-12-01');
  assert.equal(days.firstDayOfMonth(987, 1), '0987-01-01');
});

test('the first day of a month is written from the month as text', () => {
  assert.equal(days.monthStart('2026-03'), '2026-03-01');
  assert.equal(days.monthStart(days.monthOf('2026-12-29')), '2026-12-01');
});

test('text that is not a month gives no day', () => {
  assert.equal(days.parseDay(days.monthStart('2026-13')), null);
  assert.equal(days.parseDay(days.monthStart('')), null);
});

test('the last day of a month is written from the numbers of its year and month, whatever its length', () => {
  assert.equal(days.lastDayOfMonth(2026, 5), '2026-05-31');
  assert.equal(days.lastDayOfMonth(2026, 2), '2026-02-28');
  assert.equal(days.lastDayOfMonth(2024, 2), '2024-02-29');
  assert.equal(days.lastDayOfMonth(9999, 12), days.LAST_DAY);
});

test('a month after the last year has no last day', () => {
  assert.equal(days.lastDayOfMonth(10000, 5), null);
});

test('a week starts on its Monday', () => {
  // 29 December 2026 is a Tuesday.
  assert.equal(days.weekStart('2026-12-29'), '2026-12-28');
  assert.equal(days.weekStart('2026-12-28'), '2026-12-28');
  assert.equal(days.weekStart('2027-01-03'), '2026-12-28', 'a Sunday ends the week');
  assert.equal(days.weekStart('2027-01-04'), '2027-01-04');
  assert.equal(days.weekStart(days.FIRST_DAY), days.FIRST_DAY);
});

test('the week of text that is not a day is that text', () => {
  assert.equal(days.weekStart('later'), 'later');
  assert.equal(days.weekStart(''), '');
});

test('a date is so many days after the Monday of its week', () => {
  const after = (day) => days.daysAfterMonday(days.parseDay(day));
  assert.deepEqual(['2026-12-28', '2026-12-29', '2027-01-02', '2027-01-03'].map(after), [0, 1, 5, 6]);
});

test('a Saturday and a Sunday are the weekend', () => {
  assert.deepEqual(['2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04'].map(days.isWeekendDay), [
    false,
    true,
    true,
    false,
  ]);
});

test('text that is not a day is not in the weekend', () => {
  assert.equal(days.isWeekendDay('Saturday'), false);
});

test('a month is written with its year, whole or short, and text that is not a month as it is', () => {
  assert.equal(days.formatMonth('2026-03', 'en'), 'March 2026');
  assert.equal(days.formatMonth('2026-03', 'it'), 'marzo 2026');
  assert.equal(days.formatMonth('2026-03', 'en', 'short'), 'Mar 2026');
  assert.equal(days.formatMonth('March', 'en'), 'March');
});

test('a day is written in the medium style of the language', () => {
  assert.equal(days.formatDay('2026-03-05', 'en'), 'Mar 5, 2026');
  assert.equal(days.formatDay('2026-03-05', 'it'), '5 mar 2026');
  assert.equal(days.formatDay('2026-03-05', 'en', 'medium'), 'Mar 5, 2026');
});

test('a day is written as itself in a time zone behind UTC and in one ahead of it', async () => {
  const zone = process.env.TZ;
  try {
    for (const [name, device, hourAtMidnightUtc] of [
      ['new-york', 'America/New_York', 19],
      ['kiritimati', 'Pacific/Kiritimati', 14],
    ]) {
      process.env.TZ = device;
      assert.equal(new Date('2026-12-31T00:00:00Z').getHours(), hourAtMidnightUtc, 'the test is in that zone');
      // A copy of the helpers that never formatted a day: a formatter keeps the zone it was made in.
      const there = await loadModule('src/shared/units/days.ts', `days-${name}`);
      assert.equal(there.formatDay('2026-12-31', 'en'), 'Dec 31, 2026', device);
      assert.equal(there.formatDay('2026-01-01', 'it', 'long'), '1 gennaio 2026', device);
      assert.match(there.formatDayRange('2026-01-01', '2026-01-31', 'en'), /^Jan 1\s–\s31, 2026$/, device);
    }
  } finally {
    if (zone === undefined) delete process.env.TZ;
    else process.env.TZ = zone;
  }
});

test('an instant is written as the day it falls on where the person is', () => {
  const zone = process.env.TZ;
  try {
    process.env.TZ = 'Pacific/Kiritimati';
    assert.equal(days.formatInstantDay('2026-03-05T20:00:00Z', 'en'), 'Mar 6, 2026');
    process.env.TZ = 'America/New_York';
    assert.equal(days.formatInstantDay('2026-03-05T02:00:00Z', 'it'), '4 mar 2026');
  } finally {
    if (zone === undefined) delete process.env.TZ;
    else process.env.TZ = zone;
  }
  assert.equal(days.formatInstantDay('not an instant', 'en'), 'not an instant');
});

test('a day is written with the whole month in the long style', () => {
  assert.equal(days.formatDay('2026-03-05', 'en', 'long'), 'March 5, 2026');
  assert.equal(days.formatDay('2026-03-05', 'it', 'long'), '5 marzo 2026');
});

test('text that is not a day is written as it is', () => {
  assert.equal(days.formatDay('2026-02-30', 'en'), '2026-02-30');
  assert.equal(days.formatDay('soon', 'it', 'long'), 'soon');
  assert.equal(days.formatDay('', 'en'), '');
});

test('a range of days is written once, in the medium style', () => {
  assert.match(days.formatDayRange('2026-03-05', '2026-03-09', 'en'), /^Mar 5\s–\s9, 2026$/);
  assert.match(days.formatDayRange('2026-03-05', '2026-04-09', 'en'), /^Mar 5\s–\sApr 9, 2026$/);
  // Italian ranges are written with two-digit days: the language's own rule, kept.
  assert.match(days.formatDayRange('2026-03-05', '2026-04-09', 'it'), /^05 mar\s–\s09 apr 2026$/);
  assert.equal(days.formatDayRange('2026-03-05', '2026-03-05', 'en'), 'Mar 5, 2026');
  // An end that is not a day is no reason to fail: each end is written as it can be.
  assert.equal(days.formatDayRange('2026-03-05', 'later', 'en'), 'Mar 5, 2026 – later');
});
