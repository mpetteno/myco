/*
 * The catalogues the bed editor's pickers offer: read once for the garden's beds, and what the
 * editor says, with Retry, when one fails to load.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { bed } from '../../support/fixtures/planting.mjs';
import { act, button, canvasProps, click, openBed } from '../../support/ui/layout-editor.mjs';

const alert = () => document.querySelector('[role="alert"]')?.textContent ?? '';

test('a bed opened while the plant catalogue cannot load says so and offers Retry', async () => {
  await openBed(bed, { catalogueLoadError: true });
  assert.match(alert(), /Could not connect\. Check your connection and try again\./);
  assert.ok(button('Retry references'));
});

test('Retry references clears the error', async () => {
  await openBed(bed, { catalogueLoadError: true });
  globalThis.__fixture.catalogueLoadError = false;
  await click('Retry references');
  assert.doesNotMatch(alert(), /Could not connect/);
});

test('Retry references loads the catalogue again', async () => {
  await openBed(bed, { catalogueLoadError: true });
  globalThis.__fixture.catalogueLoadError = false;
  const before = globalThis.__fixture.reads.filter((name) => name === 'plants').length;
  await click('Retry references');
  assert.equal(globalThis.__fixture.reads.filter((name) => name === 'plants').length, before + 1);
  assert.equal(button('Retry references'), undefined);
});

test('a bed opened while the mulch materials cannot load says so', async () => {
  await openBed(bed, { mulchLoadError: true });
  assert.match(alert(), /Could not connect\. Check your connection and try again\./);
});

test('a second bed opened in the same garden reads no catalogue again', async () => {
  await openBed(bed, { otherBeds: [{ ...bed, id: 'bed-b', name: 'Second bed', xCm: 200 }] });
  const { reads } = globalThis.__fixture;
  // The first bed read each catalogue it shows once, and the administrator flag once for them all.
  assert.deepEqual([...reads].sort(), [
    'administrator',
    'mulch',
    'plants',
    'reference',
    'seed-mixtures',
    'translations',
  ]);
  await click('Back to garden');
  await act(async () => canvasProps('garden').selection.onSelect('bed-b', { activate: true }));
  await click('Edit bed');
  assert.match(document.body.textContent, /Second bed/);
  assert.equal(reads.length, 6, `read again: ${reads.slice(6).join(', ')}`);
});
