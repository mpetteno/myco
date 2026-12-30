/*
 * The kit's date field for a day that is always set: it keeps a day being typed, passes on
 * only a full day, and shows the day in force again when it is left unfinished. A browser
 * reports an empty text for a day that is being typed or that the month does not have, and
 * so does the page of these tests.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { act, createElement as h, render } from '../../support/ui/dom.mjs';

const external = { external: ['react', 'react-dom', 'react/jsx-runtime'] };

// Each part is loaded by the test that needs it: this file was written before them.
const kitPart = async (name) => (await loadModule(`src/shared/ui/${name}.tsx`, name, external))[name];

const input = () => document.querySelector('input');

async function type(text) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(input(), text);
    input().dispatchEvent(new window.Event('input', { bubbles: true }));
  });
}

async function leave() {
  await act(async () => {
    input().focus();
    input().blur();
  });
}

after(cleanupModules);

test('a date field keeps a day being typed and passes on only a full day', async () => {
  const DateField = await kitPart('DateField');
  const days = [];
  const field = (value) => h(DateField, { id: 'day', label: 'Date', value, onDay: (day) => days.push(day) });
  await render(field('2026-01-31'));
  assert.equal(input().value, '2026-01-31');

  // The month changed to February: there is no 31 February, so the control reports nothing.
  await type('');
  assert.deepEqual(days, [], 'an unfinished day is not passed on');
  assert.equal(input().value, '', 'the field does not snap back to the day in force');

  await type('2026-02-15');
  assert.deepEqual(days, ['2026-02-15']);
  await render(field('2026-02-15'));
  assert.equal(input().value, '2026-02-15');

  // The same day typed again is not a change.
  await type('2026-02-15');
  assert.deepEqual(days, ['2026-02-15']);
});

test('a date field left unfinished shows the day in force again', async () => {
  const DateField = await kitPart('DateField');
  const days = [];
  await render(h(DateField, { id: 'day', label: 'Date', value: '2026-01-31', onDay: (day) => days.push(day) }));
  await type('');
  await leave();
  assert.equal(input().value, '2026-01-31');
  assert.deepEqual(days, []);
});

test('a day set from outside replaces what was being typed, and Today is a button beside the field', async () => {
  const DateField = await kitPart('DateField');
  let todays = 0;
  const field = (value) =>
    h(DateField, { id: 'day', label: 'Date', value, onDay() {}, onToday: () => todays++, hint: 'Local time' });
  await render(field('2026-01-31'));
  await type('');
  await act(async () => document.querySelector('button').click());
  assert.equal(todays, 1);
  await render(field('2026-12-16'));
  assert.equal(input().value, '2026-12-16');

  assert.equal(document.querySelector('button').textContent, 'Today');
  assert.equal(document.querySelector('label').textContent, 'Date', 'Today is not part of the name');
  assert.equal(document.getElementById(input().getAttribute('aria-describedby')).textContent, 'Local time');
});

test('a checkbox field is a box named by the label that ticks it', async () => {
  const CheckboxField = await kitPart('CheckboxField');
  const ticks = [];
  await render(
    h(CheckboxField, { label: 'North garden', checked: false, onChange: (event) => ticks.push(event.target.checked) }),
  );
  const box = document.querySelector('input[type="checkbox"]');
  assert.equal(document.querySelector('label').control, box);
  assert.equal(document.querySelector('label').textContent, 'North garden');
  await act(async () => document.querySelector('label').click());
  assert.deepEqual(ticks, [true]);
});

test('a checkbox field given an error is marked, says it as its description, and keeps its name', async () => {
  const CheckboxField = await kitPart('CheckboxField');
  const box = () => document.querySelector('input[type="checkbox"]');
  const said = (attribute) => document.getElementById(box().getAttribute(attribute))?.textContent;
  const field = (error) => h(CheckboxField, { label: 'North garden', checked: false, error, onChange() {} });
  await render(field());
  const drawn = box();
  assert.equal(drawn.getAttribute('aria-invalid'), null);
  await render(field('Tick the garden'));
  assert.equal(box(), drawn, 'the box is the one that was there, so it keeps the focus');
  assert.equal(box().getAttribute('aria-invalid'), 'true');
  assert.equal(said('aria-describedby'), 'Tick the garden');
  assert.equal(said('aria-labelledby'), 'North garden');
});

test('a count field is a kit field: its label names it and its text is not small', async () => {
  const CountField = await kitPart('CountField');
  const counts = [];
  await render(
    h(CountField, { label: 'Seeds', count: 4, minimum: 1, maximum: 9, onCount: (count) => counts.push(count) }),
  );
  assert.equal(document.querySelector('label').control, input());
  assert.ok(!/\btext-(sm|xs)\b/.test(input().className), 'a field with 14 px text makes an iPhone zoom in');
  await type('');
  assert.equal(input().value, '');
  assert.deepEqual(counts, [], 'emptied above a minimum of 1, it keeps the last count');
  await type('12');
  assert.deepEqual(counts, [], 'a count above the maximum is not a count');
  await type('7');
  assert.deepEqual(counts, [7]);
});
