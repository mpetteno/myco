import assert from 'node:assert/strict';
import { test } from 'node:test';

import { patternArea } from '../../support/fixtures/patterns.mjs';
import {
  act,
  calendar,
  change,
  click,
  currentForm,
  f,
  field,
  open,
  submit,
  switchPage,
  switchView,
  visible,
} from '../../support/ui/workspace.mjs';

const crop = patternArea('single').pattern.crop;

const sown = {
  id: 'sowing',
  activityId: 'sowing',
  order: 1,
  date: '2026-03-01',
  notes: '',
  kind: 'seedbed_sowing',
  changes: [{ crop, sown: 6, transplanted: 0, lost: 0, discarded: 0 }],
};

test('a seedbed loss that fails to save keeps the form as filled in and says why', async () => {
  await open({ seedbedEvents: [structuredClone(sown)], records: [] });
  await switchPage('actualState');
  await switchView('seedbed');
  await click('Record loss or discard');
  await change(field('Date'), '2026-03-14');
  await change(field('Activity'), 'seedbed_loss');
  await change(field('Crop'), crop.id);
  await change(field('Lost'), '2');
  f().failing('saveSeedbedAdjustment');
  await submit();
  assert.match(currentForm().textContent, /Could not connect\. Check your connection and try again\./);
  assert.equal(field('Lost').value, '2');
  assert.equal(f().seedbedEvents.length, 1);
});

test('a seedbed loss refuses a day after today', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T12:00:00Z') });
  await open({ seedbedEvents: [structuredClone(sown)], records: [] });
  await switchPage('actualState');
  await switchView('seedbed');
  await click('Record loss or discard');
  assert.equal(field('Date').max, '2026-03-10');
  await change(field('Date'), '2026-03-11');
  await change(field('Crop'), crop.id);
  await change(field('Lost'), '2');
  // The browser's own check on the date stops the save and says why.
  assert.equal(field('Date').validity.rangeOverflow, true);
  await submit();
  assert.equal(f().seedbedEvents.length, 1);
});

test('a loss form opened on a later day and left untouched has nothing to lose', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date(2026, 2, 10, 12) });
  await open({ seedbedEvents: [structuredClone(sown)], records: [] });
  await switchPage('actualState');
  await switchView('seedbed');
  await calendar();
  await change(visible('aside[aria-label="Calendar"] input[type="date"]')[0], '2026-03-12');
  await click('Record loss or discard');
  assert.equal(field('Date').value, '2026-03-10');
  const leaving = new window.Event('beforeunload', { cancelable: true });
  window.dispatchEvent(leaving);
  assert.equal(leaving.defaultPrevented, false);
});

test('a loss form left open through midnight accepts the new day', async (t) => {
  const evening = new Date(2026, 2, 10, 23, 30);
  t.mock.timers.enable({ apis: ['Date'], now: evening });
  await open({ seedbedEvents: [structuredClone(sown)], records: [] });
  await switchPage('actualState');
  await switchView('seedbed');
  await click('Record loss or discard');
  await change(field('Crop'), crop.id);
  await change(field('Lost'), '2');
  assert.equal(field('Date').max, '2026-03-10');

  t.mock.timers.setTime(evening.getTime() + 60 * 60 * 1000);
  await act(async () => window.dispatchEvent(new window.Event('focus')));
  assert.equal(field('Date').max, '2026-03-11');
  assert.equal(field('Lost').value, '2', 'the form keeps what was filled in');
  await change(field('Date'), '2026-03-11');
  assert.equal(field('Date').validity.rangeOverflow, false);
});

test('a seedbed loss whose answer was lost, its form closed and filled in again, is one loss', async () => {
  await open({ seedbedEvents: [structuredClone(sown)], records: [] });
  await switchPage('actualState');
  await switchView('seedbed');
  const fillIn = async () => {
    await click('Record loss or discard');
    await change(field('Date'), '2026-03-14');
    await change(field('Activity'), 'seedbed_loss');
    await change(field('Crop'), crop.id);
    await change(field('Lost'), '2');
  };
  await fillIn();
  f().losing('saveSeedbedAdjustment');
  await submit();
  assert.match(currentForm().textContent, /Could not connect\. Check your connection and try again\./);
  assert.equal(f().seedbedEvents.length, 2, 'the loss was written');
  await click('Close');
  await click('Discard and leave');
  assert.equal(currentForm(), undefined);
  await fillIn();
  await submit();
  assert.equal(currentForm(), undefined, 'saved and closed');
  assert.equal(f().seedbedEvents.length, 2);
  assert.equal(f().activities.length, 1);
});

test('the button of a loss says it is saving', { todo: 'red: it only goes grey' }, async () => {
  await open({ seedbedEvents: [structuredClone(sown)], records: [] });
  await switchPage('actualState');
  await switchView('seedbed');
  await click('Record loss or discard');
  await change(field('Crop'), crop.id);
  await change(field('Lost'), '2');
  let answer;
  f().adjustmentSave = () => new Promise((resolve) => (answer = resolve));
  await submit();
  assert.equal(currentForm().querySelector('button[type="submit"]').textContent, 'Saving…');
  await act(async () => answer());
});
