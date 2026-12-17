/*
 * The month grid every calendar of the app draws: which day it marks as today.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { act, createElement as h, render } from '../../support/ui/dom.mjs';

const m = await loadModule('tests/ui/calendar/month-grid-modules.ts', 'month-grid', {
  external: ['react', 'react-dom', 'react/jsx-runtime'],
});

after(cleanupModules);

const navigation = { onDay() {}, onToday() {} };

const grid = (values = {}) =>
  h(
    m.I18nProvider,
    { locale: 'en' },
    h(m.WorkMonthGrid, { month: '2026-03', day: '2026-03-04', entries: [], navigation, ...values }),
  );

// The day numbers of the cells marked as today.
const marked = () => [...document.querySelectorAll('button[aria-current="date"]')].map((cell) => cell.textContent);

test('the month grid marks today, and no other day', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date(2026, 2, 10, 12, 0) });
  await render(grid());
  assert.deepEqual(marked(), ['10']);
  assert.equal(document.querySelector('button[aria-pressed="true"]').textContent, '4', 'the chosen day is another');
});

test(
  'the month grid moves its today mark at midnight',
  { todo: 'red: a day cell works out today once and keeps it (Stage 6)' },
  async (t) => {
    t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: new Date(2026, 2, 10, 23, 59, 30) });
    await render(grid());
    assert.deepEqual(marked(), ['10']);

    await act(async () => t.mock.timers.tick(30_000));
    assert.deepEqual(marked(), ['11']);

    // Drawn again for another chosen day, the grid still marks the day it is.
    await render(grid({ day: '2026-03-05' }));
    assert.deepEqual(marked(), ['11']);
  },
);
