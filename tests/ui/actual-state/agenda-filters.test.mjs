/*
 * The filters of Actual state's agenda when the layout changes under them: a phone's sheet left
 * open, then a computer's inline fields, which apply as they change.
 */

import assert from 'node:assert/strict';
import { after, afterEach, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { act, createElement as h, render } from '../../support/ui/dom.mjs';
import { inWorkspace } from '../../support/ui/navigation.mjs';

const m = await loadModule('tests/ui/actual-state/agenda-filters-modules.ts', 'agenda-filters', {
  external: ['react', 'react-dom', 'react/jsx-runtime'],
});

after(cleanupModules);

afterEach(() => render(null));

// A window whose width the test changes: a phone's at first.
function resizableWindow() {
  const previous = window.matchMedia;
  const listeners = new Set();
  let phone = true;
  window.matchMedia = (query) => ({
    get matches() {
      return phone && query.startsWith('(max-width: 639px)');
    },
    addEventListener: (_, listener) => listeners.add(listener),
    removeEventListener: (_, listener) => listeners.delete(listener),
  });
  return {
    widen: () => {
      phone = false;
      for (const listener of listeners) listener();
    },
    restore: () => {
      window.matchMedia = previous;
    },
  };
}

// The agenda with its filters, the applied ones written beside it.
function Agenda() {
  const filters = m.useCalendarFilters();
  return h(
    'div',
    null,
    h('output', { id: 'applied' }, JSON.stringify(filters.filters)),
    h(m.CalendarAgenda, {
      day: '2026-12-22',
      entries: [],
      selection: { outcomeShown: false },
      filters,
      beds: { choices: new Map() },
      busy: false,
      onEntry() {},
    }),
  );
}

// Chooses `value` in a select, as a person does.
const choose = (select, value) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set.call(select, value);
    select.dispatchEvent(new window.Event('change', { bubbles: true }));
  });

const button = (text) => [...document.querySelectorAll('button')].find((item) => item.textContent === text);
const applied = () => JSON.parse(document.getElementById('applied').textContent);

const inlineAfterSheet = { todo: 'red: the inline filters apply after a phone sheet was left open (Stage 6zl)' };

test(
  'a phone sheet left open, then a computer: the inline filters apply as they change',
  inlineAfterSheet,
  async (t) => {
    const screen = resizableWindow();
    t.after(screen.restore);
    await render(inWorkspace(m, h(m.I18nProvider, { locale: 'en' }, h(Agenda))));
    await act(async () => button('Filters').click());
    assert.ok(document.querySelector('dialog[open]'), 'the sheet is open');
    await act(async () => screen.widen());
    assert.equal(document.querySelector('dialog[open]'), null, 'no sheet on a computer');
    await act(async () => button('Filters').click());
    await choose(document.getElementById('timeline-status'), 'planned');
    assert.equal(applied().status, 'planned');
    assert.equal(document.getElementById('timeline-status').value, 'planned');
  },
);
