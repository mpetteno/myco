import assert from 'node:assert/strict';
import { test } from 'node:test';

import { areaPlan, broadcast, rows } from '../../support/fixtures/areas.mjs';
import { bed, snapshot } from '../../support/fixtures/planting.mjs';
import {
  act,
  button,
  click,
  confirmDeleteAllAreas,
  openBed,
  selectArea,
  type,
  deselectBed,
} from '../../support/ui/layout-editor.mjs';

test('the bed summary groups plant totals by type, shows area dimensions and updates without making edits', async () => {
  await openBed();
  assert.equal(button('Plan'), undefined);
  await click('Summary');
  assert.match(document.querySelector('aside[aria-label="Bed summary"]').textContent, /No areas yet/);
  await click('Add area');
  await click('Split selected area');
  await click('Summary');
  const writes = globalThis.__fixture.saves.length;
  const plants = document.querySelector('section[aria-label="Plants by type"]');
  assert.equal(plants.querySelectorAll('li').length, 1);
  assert.match(plants.textContent, /Type A.*12 plants · 2 areas/);
  assert.match(document.querySelector('section[aria-label="Planting area recap"]').textContent, /100 × 100 cm/);
  const details = document.querySelector('aside[aria-label="Bed summary"]');
  assert.match(details.textContent, /Bed surface2 m²/);
  assert.match(details.textContent, /Outside areas0 m²/);
  assert.equal(
    details.querySelectorAll('input:not([type="date"])').length,
    0,
    'Recap only adds the advice date control',
  );
  await selectArea();
  assert.equal(document.querySelector('section[aria-label="Area settings"] input[type="checkbox"]'), null);
  await type('planting-plant-spacing', '10');
  await click('Summary');
  assert.match(document.querySelector('section[aria-label="Plants by type"]').textContent, /22 plants · 2 areas/);
  assert.equal(globalThis.__fixture.saves.length, writes + 1, 'switching menus does not save garden changes');
});

test('the bed summary names the format of each area, and counts the plants of both formats as one crop', async () => {
  const sown = { kind: 'crop', crop: { ...snapshot, id: 'type-b', name: 'Type B', format: 'Organic' } };
  const plan = areaPlan(
    rows({ lengthCm: 70, crop: { ...snapshot, format: 'F1' } }),
    rows({ id: 'area-b', yCm: 70, lengthCm: 70, crop: { ...snapshot, format: 'Standard' } }),
    broadcast({ id: 'area-c', yCm: 140, lengthCm: 60, purpose: 'crop', sowing: sown }),
  );
  await openBed({ ...bed, areaPlan: plan });
  await click('Summary');
  const plants = document.querySelector('section[aria-label="Plants by type"]');
  assert.equal(plants.querySelectorAll('li').length, 1, 'a format is a note on the area, not another plant');
  assert.match(plants.textContent, /Type A.*plants · 2 areas/);
  assert.doesNotMatch(plants.textContent, /F1|Standard/);
  const recap = document.querySelector('section[aria-label="Planting area recap"]').textContent;
  assert.match(recap, /Type A \(F1\)/);
  assert.match(recap, /Type A \(Standard\)/);
  const summary = document.querySelector('aside[aria-label="Bed summary"]').textContent;
  assert.match(summary, /Type B \(Organic\) · 12\.5 g\/m²/, 'a sown area names its format too');
});

test('the garden summary totals plants across copied beds and shows their full footprint without creating edits', async () => {
  const plan = areaPlan(
    rows({ lengthCm: 100 }),
    rows({ id: 'area-b', yCm: 100, lengthCm: 100, crop: { ...snapshot, id: 'type-b', name: 'Type B' } }),
  );
  await openBed({ ...bed, areaPlan: plan });
  await click('Back to garden');
  await act(async () =>
    window.dispatchEvent(
      new window.KeyboardEvent('keydown', { key: 'c', ctrlKey: true, bubbles: true, cancelable: true }),
    ),
  );
  await act(async () =>
    window.dispatchEvent(
      new window.KeyboardEvent('keydown', { key: 'v', ctrlKey: true, bubbles: true, cancelable: true }),
    ),
  );
  const fixture = globalThis.__fixture,
    writes = fixture.saves.length;
  await deselectBed();
  await click('Summary');
  const summary = document.querySelector('aside[aria-label="Garden summary"]');
  assert.equal(document.querySelector('dialog'), null);
  assert.match(summary.textContent, /Garden summary/);
  assert.match(summary.textContent, /Garden surface25 m²/);
  assert.match(summary.textContent, /Beds2/);
  assert.match(summary.textContent, /Total plants24/);
  assert.match(summary.textContent, /Area occupied by beds4 m²/);
  assert.match(summary.textContent, /Area outside beds21 m²/);
  const totals = summary.querySelector('section[aria-label="Garden plants by type"]');
  assert.match(totals.textContent, /Type A12 plants/);
  assert.match(totals.textContent, /Type B12 plants/);
  assert.equal(summary.querySelector('input'), null);
  assert.equal(fixture.saves.length, writes, 'opening Recap does not change the garden');
});

test('the garden summary shows zero plants while counting beds without planting plans', async () => {
  await openBed();
  await click('Back to garden');
  await deselectBed();
  await click('Summary');
  const summary = document.querySelector('aside[aria-label="Garden summary"]');
  assert.match(summary.textContent, /No plant rows or broadcast sowing in these beds yet/);
  assert.match(summary.textContent, /Area occupied by beds2 m²/);
  assert.equal(globalThis.__fixture.saves.length, 0);
});

test('phone Recap exposes bulk deletion and returns to Recap after cancelling', async () => {
  const media = window.matchMedia;
  window.matchMedia = (query) => ({
    matches: query.startsWith('(max-width: 639px)'),
    addEventListener() {},
    removeEventListener() {},
  });
  try {
    await openBed({ ...bed, areaPlan: areaPlan(rows()) }, { selectArea: false });
    assert.equal(Boolean(button('Delete all areas')), false);
    await click('Summary');
    assert.ok(document.querySelector('dialog[open]').contains(button('Delete all areas')));
    await click('Delete all areas');
    await click('Keep areas');
    assert.ok(document.querySelector('dialog[open]').contains(button('Delete all areas')));
    assert.equal(globalThis.__fixture.saves.length, 0);
    await click('Delete all areas');
    await confirmDeleteAllAreas();
    assert.equal(Boolean(button('Delete all areas')), false);
    assert.equal(globalThis.__fixture.saves.at(-1).beds[0].areaPlan.areas.length, 0);
  } finally {
    window.matchMedia = media;
  }
});
