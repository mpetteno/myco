/*
 * Days as the app keeps them ('YYYY-MM-DD'): the first and the last one, adding days and years,
 * and how a person reads a day in English and Italian.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const days = await loadModule('src/shared/units/days.ts', 'days');
after(cleanupModules);

const red = (what) => ({ todo: `red: ${what} (Stage 6)` });

test('the first day is the first one a day can be read from', red('the first day has no name'), () => {
  assert.equal(days.FIRST_DAY, '0001-01-01');
  assert.ok(days.parseDay(days.FIRST_DAY));
  assert.equal(days.parseDay('0000-12-31'), null);
});

test('adding days crosses months and leap days', red('there is no addDays'), () => {
  assert.equal(days.addDays('2026-02-28', 1), '2026-03-01');
  assert.equal(days.addDays('2024-02-28', 1), '2024-02-29');
  assert.equal(days.addDays('2026-01-01', -1), '2025-12-31');
  assert.equal(days.addDays('2026-05-10', 0), '2026-05-10');
  assert.equal(days.addDays('2026-05-10', 365), '2027-05-10');
});

test('adding days stops at the first and the last day', red('there is no addDays'), () => {
  assert.equal(days.addDays('0001-01-02', -1), '0001-01-01');
  assert.equal(days.addDays('0001-01-01', -1), null);
  assert.equal(days.addDays('9999-12-30', 1), '9999-12-31');
  assert.equal(days.addDays('9999-12-31', 1), null);
  // Further than a date can hold: no day, and no error.
  assert.equal(days.addDays('2026-05-10', 1e12), null);
  assert.equal(days.addDays('2026-05-10', -1e12), null);
});

test('adding days to text that is not a day gives nothing', red('there is no addDays'), () => {
  assert.equal(days.addDays('2026-02-30', 1), null);
  assert.equal(days.addDays('2026-5-1', 1), null);
  assert.equal(days.addDays('', 1), null);
});

test(
  'a year after 29 February is 1 March, as the text compared before',
  red('the shifted day is 29 February of a year without one'),
  () => {
    assert.equal(days.shiftYears('2024-02-29', 1), '2025-03-01');
    assert.equal(days.shiftYears('2024-02-29', -3), '2021-03-01');
    assert.equal(days.shiftYears('2024-02-29', 4), '2028-02-29');
    assert.equal(days.shiftYears('2024-02-28', 1), '2025-02-28');
    assert.equal(days.shiftYears('2026-05-10', -3), '2023-05-10');
    // Every result is a day the app can read.
    for (const years of [-4, -1, 1, 2, 3, 4, 76]) assert.ok(days.parseDay(days.shiftYears('2024-02-29', years)));
  },
);

test('a day is written in the medium style of the language', red('there is no formatDay'), () => {
  assert.equal(days.formatDay('2026-03-05', 'en'), 'Mar 5, 2026');
  assert.equal(days.formatDay('2026-03-05', 'it'), '5 mar 2026');
  assert.equal(days.formatDay('2026-03-05', 'en', 'medium'), 'Mar 5, 2026');
  // The day itself, whatever the device's time zone: the last day of a year stays in it.
  assert.equal(days.formatDay('2026-12-31', 'en'), 'Dec 31, 2026');
  assert.equal(days.formatDay('2026-01-01', 'it'), '1 gen 2026');
});

test('a day is written with the whole month in the long style', red('there is no formatDay'), () => {
  assert.equal(days.formatDay('2026-03-05', 'en', 'long'), 'March 5, 2026');
  assert.equal(days.formatDay('2026-03-05', 'it', 'long'), '5 marzo 2026');
});

test('text that is not a day is written as it is', red('there is no formatDay'), () => {
  assert.equal(days.formatDay('2026-02-30', 'en'), '2026-02-30');
  assert.equal(days.formatDay('soon', 'it', 'long'), 'soon');
  assert.equal(days.formatDay('', 'en'), '');
});

test('a range of days is written once, in the medium style', red('there is no formatDayRange'), () => {
  assert.match(days.formatDayRange('2026-03-05', '2026-03-09', 'en'), /^Mar 5\s–\s9, 2026$/);
  assert.match(days.formatDayRange('2026-03-05', '2026-04-09', 'en'), /^Mar 5\s–\sApr 9, 2026$/);
  // Italian ranges are written with two-digit days: the language's own rule, kept.
  assert.match(days.formatDayRange('2026-03-05', '2026-04-09', 'it'), /^05 mar\s–\s09 apr 2026$/);
  assert.equal(days.formatDayRange('2026-03-05', '2026-03-05', 'en'), 'Mar 5, 2026');
  // An end that is not a day is no reason to fail: each end is written as it can be.
  assert.equal(days.formatDayRange('2026-03-05', 'later', 'en'), 'Mar 5, 2026 – later');
});
