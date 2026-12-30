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

// A bed with one area added and split in two, and its summary open.
async function summaryOfTwoAreas() {
  await openBed();
  await click('Add area');
  await click('Split selected area');
  await click('Summary');
}

test('the summary of a bed without areas says that it has none', async () => {
  await openBed();
  assert.equal(button('Plan'), undefined);
  await click('Summary');
  assert.match(document.querySelector('aside[aria-label="Bed summary"]').textContent, /No areas yet/);
});

test('the bed summary groups plant totals by crop and shows the size of each area and of the bed, with nothing to fill in', async () => {
  await summaryOfTwoAreas();
  const plants = document.querySelector('section[aria-label="Plants by crop"]');
  assert.equal(plants.querySelectorAll('li').length, 1);
  assert.match(plants.textContent, /Type A.*in 2 areas.*12 plants/);
  assert.match(
    document.querySelector('aside[aria-label="Bed summary"] section[aria-label="Areas"]').textContent,
    /100 × 100 cm/,
  );
  const details = document.querySelector('aside[aria-label="Bed summary"]');
  assert.match(details.textContent, /Bed surface2 m²/);
  assert.match(details.textContent, /Outside areas0 m²/);
  assert.equal(
    details.querySelectorAll('input:not([type="date"])').length,
    0,
    'Recap only adds the advice date control',
  );
});

test('the bed summary follows a change of an area, which is all that is saved on the way', async () => {
  await summaryOfTwoAreas();
  const writes = globalThis.__fixture.saves.length;
  await selectArea();
  assert.equal(document.querySelector('section[aria-label="Area settings"] input[type="checkbox"]'), null);
  await type('planting-plant-spacing', '10');
  await click('Summary');
  assert.match(document.querySelector('section[aria-label="Plants by crop"]').textContent, /in 2 areas.*22 plants/);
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
  const plants = document.querySelector('section[aria-label="Plants by crop"]');
  assert.equal(plants.querySelectorAll('li').length, 1, 'a format is a note on the area, not another plant');
  assert.match(plants.textContent, /Type A.*in 2 areas.*plants/);
  assert.doesNotMatch(plants.textContent, /F1|Standard/);
  const recap = document.querySelector('aside[aria-label="Bed summary"] section[aria-label="Areas"]').textContent;
  assert.match(recap, /Type A \(F1\)/);
  assert.match(recap, /Type A \(Standard\)/);
  const summary = document.querySelector('aside[aria-label="Bed summary"]').textContent;
  assert.match(
    summary,
    /Area 3 · Type B \(Organic\)100 × 60 cm · 0\.6 m²Broadcast sowing · 12\.5 g\/m²/,
    'a sown area names its format too',
  );
});

test('an area planted in turns says so in the summary', async () => {
  const first = rows({ lengthCm: 100, succession: { turns: 3 } });
  await openBed({ ...bed, areaPlan: areaPlan(first, rows({ id: 'area-b', yCm: 100, lengthCm: 100 })) });
  await click('Summary');
  const areas = [...document.querySelectorAll('aside[aria-label="Bed summary"] section[aria-label="Areas"] li')];
  assert.deepEqual(
    areas.map((item) => item.textContent.includes('Planted in 3 turns')),
    [true, false],
  );
});

test('the bed summary tells how its crops stand together, each pair once, and says where the catalogue is silent', async () => {
  const other = (id, cultivar) => ({
    ...snapshot,
    id,
    name: `Type ${id}`,
    ...(cultivar ? { cultivarId: cultivar, cultivarName: cultivar, cultivarVersion: 1 } : {}),
  });
  const crops = [snapshot, other('b', 'Red'), other('b', 'Blue'), other('c'), other('d')];
  const plan = areaPlan(
    ...crops.map((crop, index) => rows({ id: `area-${index}`, yCm: index * 40, lengthCm: 40, crop })),
  );
  const rule = (id, second, relationship, notes) => ({
    id,
    version: 1,
    first: { kind: 'crop', id: snapshot.id },
    second: { kind: 'crop', id: second },
    relationship,
    notes,
  });
  const rules = [rule('one', 'b', 'companion', 'Onion'), rule('two', 'c', 'caution', 'They share pests.')];
  await openBed({ ...bed, areaPlan: plan }, { prepare: (fixture) => Object.assign(fixture.catalogue, { rules }) });
  await click('Summary');
  const companions = document.querySelector('section[aria-label="Companions"]');
  const pairs = [...companions.querySelectorAll('li')].map((item) => item.textContent);
  assert.deepEqual(pairs, ['Type A + Type cThey share pests.', 'Type A + Type b']);
  assert.match(companions.textContent, /Better apart.*Good together.*no information on the other pairs/);
  assert.doesNotMatch(companions.textContent, /Onion/, 'the name a source gave the plant is no explanation');
  const areas = document.querySelector('aside[aria-label="Bed summary"] section[aria-label="Areas"]');
  assert.match(areas.textContent, /Area 2 · Type b · Red/);
});

test('the bed summary names the crops too close to another of their family, one line for each family', async () => {
  const other = (id, familyId) => ({ ...snapshot, id, name: `Type ${id}`, familyId, familyName: `Named ${familyId}` });
  const crops = [snapshot, other('b', snapshot.familyId), other('c', 'family-c')];
  const plan = areaPlan(
    ...crops.map((crop, index) => rows({ id: `area-${index}`, yCm: index * 40, lengthCm: 40, crop })),
  );
  await openBed({ ...bed, areaPlan: plan });
  await click('Summary');
  const relatives = document.querySelector('section[aria-label="Same family close together"]');
  assert.match(relatives.textContent, /within 2 m of each other/);
  assert.deepEqual(
    [...relatives.querySelectorAll('li')].map((item) => item.textContent),
    ['Family A: Type A and Type b'],
  );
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
  const totals = summary.querySelector('section[aria-label="Garden plants by crop"]');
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

// A bed whose plan has an area wider than the bed itself, which no plants can be counted in.
const unreadable = (id, name, xCm) => ({ ...bed, id, name, xCm, areaPlan: areaPlan(rows({ widthCm: 500 })) });

test('the garden summary names the beds whose plans cannot be counted as a list', async () => {
  await openBed(bed, {
    otherBeds: [unreadable('bed-b', 'North', 120), unreadable('bed-c', 'South', 240), unreadable('bed-d', 'West', 360)],
  });
  await click('Back to garden');
  await deselectBed();
  await click('Summary');
  const summary = document.querySelector('aside[aria-label="Garden summary"]');
  assert.equal(
    summary.querySelector('[role=alert]').textContent,
    'Plant totals are unavailable. Check the planting plans in: North, South, and West.',
  );
});

// A garden of one bed with three areas of tomato, two of them of a cultivar, under cardboard or
// living basil: its summary open. Answers the section of the summary with a given name.
async function tomatoGardenSummary() {
  const tomato = (cultivar) => ({
    ...snapshot,
    name: 'Tomato',
    ...(cultivar && { cultivarId: cultivar, cultivarName: cultivar, cultivarVersion: 1 }),
  });
  const basil = {
    id: 'living:crop:basil',
    name: 'Basil',
    notes: '',
    version: 1,
    cropId: 'basil',
    categoryCode: 'living',
  };
  const material = { id: 'cardboard', name: 'Cardboard', notes: '', version: 1, estimateMode: 'sheet' };
  const plan = areaPlan(
    rows({ lengthCm: 60, crop: tomato('Roma'), mulch: [{ id: 'one', material }] }),
    rows({ id: 'area-b', yCm: 60, lengthCm: 60, crop: tomato('Datterino'), mulch: [{ id: 'two', material: basil }] }),
    rows({ id: 'area-c', yCm: 120, lengthCm: 60, crop: tomato(), mulch: [{ id: 'three', material }] }),
  );
  await openBed({ ...bed, areaPlan: plan });
  await click('Back to garden');
  await deselectBed();
  await click('Summary');
  return (label) => document.querySelector(`aside[aria-label="Garden summary"] section[aria-label="${label}"]`);
}

test('the garden summary lists cultivars under their crop', async () => {
  const section = await tomatoGardenSummary();
  const crops = section('Garden plants by crop').querySelectorAll('section > ul > li');
  assert.equal(crops.length, 1);
  const each = [...crops[0].querySelectorAll('li')].map((item) => item.textContent.replace(/\d+$/, ''));
  assert.deepEqual(each, ['Without a cultivar', 'Datterino', 'Roma']);
  assert.match(crops[0].textContent, /^Tomato\d+ plants/);
});

test('the garden summary lists each mulch with the areas that have it', async () => {
  const section = await tomatoGardenSummary();
  assert.match(
    section('Mulch').textContent,
    /^MulchCardboard1 m².*Kitchen bed: areas 1 and 3Living mulchBasilKitchen bed: area 2/,
  );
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
