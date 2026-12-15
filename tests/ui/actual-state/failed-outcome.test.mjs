import assert from 'node:assert/strict';
import { test } from 'node:test';

import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import {
  act,
  canvasProps,
  change,
  click,
  currentForm,
  day,
  f,
  field,
  garden,
  open,
  record,
  shiftDay,
  submit,
} from '../../support/ui/workspace.mjs';

test('a plant outcome that fails to save keeps the form as filled in and says why', async () => {
  const area = patternArea('single', { lengthCm: 100, occupiedPlantPositions: ['0:0:0'] });
  const recorded = { ...garden, beds: [{ ...garden.beds[0], areaPlan: patternPlan(area) }] };
  await open({ historyEvents: [record('plants', shiftDay(day(), -1), recorded)] });
  await click('Select fixture bed');
  await click('Inspect bed');
  await act(async () => canvasProps().selection.onSelect(area.id));
  await click('Select plants');
  await click('Select all');
  await click('Mark dead');
  await change(field('Comment'), 'Lost to frost.');
  f().failing('saveOutcome');
  await submit();
  assert.match(currentForm().textContent, /The garden version could not be loaded or saved/);
  assert.equal(field('Comment').value, 'Lost to frost.');
  assert.equal(f().historyEvents.length, 1);
});

test('a plant outcome dated tomorrow shows the app message', async () => {
  const area = patternArea('single', { lengthCm: 100, occupiedPlantPositions: ['0:0:0'] });
  const recorded = { ...garden, beds: [{ ...garden.beds[0], areaPlan: patternPlan(area) }] };
  await open({ historyEvents: [record('plants', shiftDay(day(), -1), recorded)] });
  await click('Select fixture bed');
  await click('Inspect bed');
  await act(async () => canvasProps().selection.onSelect(area.id));
  await click('Select plants');
  await click('Select all');
  await click('Mark dead');
  await change(field('Date of harvest or loss'), shiftDay(day(), 1));
  await submit();
  assert.match(currentForm().querySelector('[role="alert"]')?.textContent ?? '', /Choose today or an earlier date/);
  assert.equal(document.activeElement, field('Date of harvest or loss'));
  assert.equal(f().historyEvents.length, 1);
});

test('the browser warns before closing the page while a plant outcome is typed', async () => {
  const area = patternArea('single', { lengthCm: 100, occupiedPlantPositions: ['0:0:0'] });
  const recorded = { ...garden, beds: [{ ...garden.beds[0], areaPlan: patternPlan(area) }] };
  await open({ historyEvents: [record('plants', shiftDay(day(), -1), recorded)] });
  await click('Select fixture bed');
  await click('Inspect bed');
  await act(async () => canvasProps().selection.onSelect(area.id));
  await click('Select plants');
  await click('Select all');
  await click('Mark dead');
  await change(field('Comment'), 'Lost to frost.');
  const warning = new window.Event('beforeunload', { cancelable: true });
  window.dispatchEvent(warning);
  assert.equal(warning.defaultPrevented, true);
});

test(
  'a plant outcome that hits a programming fault shows the connection message, not the fault text',
  { todo: 'red: the timeline mapper passes on the text of any error without a code (Stage 2)' },
  async () => {
    const area = patternArea('single', { lengthCm: 100, occupiedPlantPositions: ['0:0:0'] });
    const recorded = { ...garden, beds: [{ ...garden.beds[0], areaPlan: patternPlan(area) }] };
    await open({ historyEvents: [record('plants', shiftDay(day(), -1), recorded)] });
    await click('Select fixture bed');
    await click('Inspect bed');
    await act(async () => canvasProps().selection.onSelect(area.id));
    await click('Select plants');
    await click('Select all');
    await click('Mark dead');
    f().failing('saveOutcome', new TypeError("Cannot read properties of undefined (reading 'id')"));
    await submit();
    assert.doesNotMatch(currentForm().textContent, /Cannot read properties/);
    assert.match(currentForm().textContent, /Check your connection/);
  },
);
