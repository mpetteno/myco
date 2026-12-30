/*
 * Surfaces as a person reads them: whole from 1 m² up, and with a decimal where an amount is
 * worked out from them.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const area = await loadModule('src/shared/units/area.ts', 'area');
after(cleanupModules);

test('a surface is whole from 1 m² up', () => {
  assert.equal(area.formatArea(15_000, 'en'), '2 m²');
  assert.equal(area.formatArea(120_000, 'en'), '12 m²');
});

test('a surface under 1 m² has two digits, written as the language writes them', () => {
  assert.equal(area.formatArea(2_550, 'en'), '0.26 m²');
  assert.equal(area.formatArea(2_550, 'it'), '0,26 m²');
});

test('a surface just under 1 m² is never shown as 1 m²', () => {
  assert.equal(area.formatArea(9_960, 'en'), '0.996 m²');
});

test('the ground an amount is worked out from keeps one decimal from 1 m² up', () => {
  assert.equal(area.formatDosedArea(15_000, 'en'), '1.5 m²');
  assert.equal(area.formatDosedArea(15_000, 'it'), '1,5 m²');
  assert.equal(area.formatDosedArea(10_000, 'en'), '1 m²');
  assert.equal(area.formatDosedArea(123_400, 'en'), '12.3 m²');
  assert.equal(area.formatDosedArea(2_550, 'en'), '0.26 m²');
});
