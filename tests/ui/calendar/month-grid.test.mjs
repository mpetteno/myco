/*
 * The month grid every calendar of the app draws: which day it marks as today, how its header
 * steps between months or records, and what a day shows.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { act, createElement as h, render } from '../../support/ui/dom.mjs';

const m = await loadModule('tests/ui/calendar/month-grid-modules.ts', 'month-grid', {
  external: ['react', 'react-dom', 'react/jsx-runtime'],
});

after(cleanupModules);

const grid = ({ day = '2026-03-04' } = {}) =>
  h(
    m.I18nProvider,
    { locale: 'en' },
    h(
      m.MonthGrid,
      { month: '2026-03' },
      h(m.MonthSteps, { onMonth() {}, onToday() {} }),
      h(m.MonthDays, { day, onDay() {} }),
    ),
  );

// The day numbers of the cells marked as today.
const marked = () => [...document.querySelectorAll('button[aria-current="date"]')].map((cell) => cell.textContent);

test('the month grid marks today, and no other day', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date(2026, 2, 10, 12, 0) });
  await render(grid());
  assert.deepEqual(marked(), ['10']);
  assert.equal(document.querySelector('button[aria-pressed="true"]').textContent, '4', 'the chosen day is another');
});

test('the month grid moves its today mark at midnight', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: new Date(2026, 2, 10, 23, 59, 30) });
  await render(grid());
  assert.deepEqual(marked(), ['10']);

  await act(async () => t.mock.timers.tick(30_000));
  assert.deepEqual(marked(), ['11']);

  // Drawn again for another chosen day, the grid still marks the day it is.
  await render(grid({ day: '2026-03-05' }));
  assert.deepEqual(marked(), ['11']);
});

// A grid made of its parts: the frame, one header and the days.
const parts = (frame, header, days = {}) =>
  h(
    m.I18nProvider,
    { locale: 'en' },
    h(m.MonthGrid, { month: '2026-03', ...frame }, header, h(m.MonthDays, { day: '2026-03-04', onDay() {}, ...days })),
  );

const labelled = (label) =>
  [...document.querySelectorAll('button')].find(
    (item) => item.getAttribute('aria-label') === label || item.textContent.trim() === label,
  );

const press = (label) => act(async () => labelled(label).click());

test('the month steps move one month and stop at the first month allowed', async () => {
  const months = [];
  const steps = h(m.MonthSteps, { onMonth: (month) => months.push(month), onToday() {} });
  await render(parts({ minDay: '2026-02-10' }, steps));
  assert.equal(document.querySelector('section[aria-label="Month calendar"] h2').textContent, 'March 2026');
  await press('Previous work month');
  await press('Next work month');
  assert.deepEqual(months, ['2026-02', '2026-04']);

  await render(parts({ month: '2026-02', minDay: '2026-02-10' }, steps));
  assert.equal(labelled('Previous work month').disabled, true);
  assert.equal(labelled('Next work month').disabled, false);
  assert.equal(labelled('9').disabled, true, 'a day before the first one allowed is off');
  assert.equal(labelled('10').disabled, false);

  await render(parts({ disabled: true }, steps));
  for (const label of ['Previous work month', 'Next work month', 'Today', '4'])
    assert.equal(labelled(label).disabled, true, label);
});

test('the Today button is there only with its action', async () => {
  let today = 0;
  await render(parts({}, h(m.MonthSteps, { onMonth() {}, onToday: () => today++ })));
  await press('Today');
  assert.equal(today, 1);

  await render(parts({}, h(m.MonthSteps, { onMonth() {} })));
  assert.equal(labelled('Today'), undefined);
});

test('the record steps go to the neighbouring record, and are off without one', async () => {
  const seen = [];
  const steps = (previous, next) => h(m.RecordSteps, { onPrevious: previous, onNext: next });
  await render(
    parts(
      { compact: true },
      steps(
        () => seen.push('previous'),
        () => seen.push('next'),
      ),
    ),
  );
  assert.equal(document.querySelector('section[aria-label="Month calendar"] h2').textContent, 'Mar 2026');
  assert.equal(labelled('Today'), undefined);
  assert.equal(labelled('Previous work month'), undefined);
  await press('Previous record');
  await press('Next record');
  assert.deepEqual(seen, ['previous', 'next']);

  await render(
    parts(
      {},
      steps(undefined, () => {}),
    ),
  );
  assert.equal(labelled('Previous record').disabled, true);
  assert.equal(labelled('Next record').disabled, false);
});

test('a day shows the content, the mark and the harvest it is given, and says them', async () => {
  const chosen = [];
  await render(
    parts({}, h(m.MonthSteps, { onMonth() {} }), {
      onDay: (day) => chosen.push(day),
      entries: [{ id: 'a', date: '2026-03-12', status: 'planned' }],
      renderContent: (day) => (day === '2026-03-12' ? h('i', null, 'Sow') : null),
      marker: { date: '2026-03-12', label: 'First record', symbol: '⚑' },
      harvestCounts: new Map([['2026-03-12', 1]]),
    }),
  );
  const day = labelled('Mar 12, 2026, 1 activity, First record, 1 entry in harvest season');
  assert.ok(day);
  assert.equal(day.querySelector('i').textContent, 'Sow');
  assert.match(day.textContent, /⚑/);
  assert.match(day.textContent, /◆/);
  assert.match(day.textContent, /●/);
  // Every day keeps room for content, also a day that has none.
  const block = (button) => button.querySelector(':scope > span:not([aria-hidden])');
  assert.equal(block(day).textContent, 'Sow');
  const empty = block(document.querySelector('button[aria-label^="Mar 13, 2026"]'));
  assert.ok(empty, 'a day without content keeps its content block');
  assert.equal(empty.textContent, '');
  await act(async () => day.click());
  assert.deepEqual(chosen, ['2026-03-12']);

  await render(
    parts({}, null, { decorate: (day) => ({ label: `Day ${day}`, badge: day === '2026-03-12' ? '✓' : undefined }) }),
  );
  assert.match(labelled('Day 2026-03-12').textContent, /✓/);
  assert.doesNotMatch(labelled('Day 2026-03-13').textContent, /✓/, 'the badge is on the decorated day only');
});

test('the legend under the grid is what the screen places there', async () => {
  const section = () => document.querySelector('section[aria-label="Month calendar"]');
  await render(parts({}, null));
  assert.doesNotMatch(section().textContent, /Amber: planned/);

  const grid = (legend) =>
    h(
      m.I18nProvider,
      { locale: 'en' },
      h(m.MonthGrid, { month: '2026-03' }, h(m.MonthDays, { day: '2026-03-04', onDay() {} }), legend),
    );
  await render(grid(h(m.MonthLegend)));
  assert.match(section().textContent, /Amber: planned/);
  assert.doesNotMatch(section().textContent, /In harvest season/);

  await render(grid(h(m.MonthLegend, { harvest: true })));
  assert.match(section().textContent, /Amber: planned.*In harvest season/);
});

test('today is bold and underlined, chosen or not', { todo: 'red: no visible mark' }, async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date(2026, 2, 10, 12, 0) });
  const marks = () =>
    [...document.querySelectorAll('.font-bold.underline')].map((item) => item.closest('button')?.textContent);
  await render(grid());
  assert.deepEqual(marks(), ['10']);
  await render(grid({ day: '2026-03-10' }));
  assert.deepEqual(marks(), ['10']);
});

test(
  'the advised days are light blue, and the suggested one has the thick border',
  { todo: 'red: green' },
  async () => {
    const tones = { '2026-03-12': 'possible', '2026-03-13': 'suggested', '2026-03-14': 'regional' };
    await render(
      parts({}, h(m.MonthSteps, { onMonth() {} }), { decorate: (day) => ({ label: `Day ${day}`, tone: tones[day] }) }),
    );
    const look = (day) => labelled(`Day ${day}`).className;
    assert.match(look('2026-03-12'), /bg-blue-100/);
    assert.match(look('2026-03-12'), /(^| )ring-1 /);
    assert.match(look('2026-03-13'), /bg-blue-100/);
    assert.match(look('2026-03-13'), /(^| )ring-2 /);
    assert.doesNotMatch(look('2026-03-14'), /bg-blue-100/);
    assert.match(look('2026-03-14'), /ring-stone-400/);
    for (const day of Object.keys(tones)) assert.doesNotMatch(look(day), /bg-(green|amber)-100/, day);
  },
);
