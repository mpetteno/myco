import assert from 'node:assert/strict';
import { test } from 'node:test';

import { patternArea } from '../../support/fixtures/patterns.mjs';
import {
  change,
  click,
  currentForm,
  f,
  field,
  open,
  submit,
  switchPage,
  switchView,
} from '../../support/ui/workspace.mjs';

const plant = patternArea('single').pattern.plant;

const sown = {
  id: 'sowing',
  taskId: 'sowing',
  order: 1,
  date: '2026-03-01',
  notes: '',
  kind: 'seedbed_sowing',
  changes: [{ plant, sown: 6, transplanted: 0, lost: 0, discarded: 0 }],
};

test('a seedbed loss that fails to save keeps the form as filled in and says why', async () => {
  await open({ seedbedEvents: [structuredClone(sown)], historyEvents: [] });
  await switchPage('inspect');
  await switchView('seedbed');
  await click('Record loss or discard');
  await change(field('Date'), '2026-03-14');
  await change(field('Activity'), 'loss');
  await change(field('Crop'), plant.id);
  await change(field('Lost'), '2');
  f().failing('saveSeedbedAdjustment');
  await submit();
  assert.match(currentForm().textContent, /The garden version could not be loaded or saved/);
  assert.equal(field('Lost').value, '2');
  assert.equal(f().seedbedEvents.length, 1);
});
