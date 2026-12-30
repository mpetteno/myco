import assert from 'node:assert/strict';
import { test } from 'node:test';

import { areaPlan, rows } from '../../support/fixtures/areas.mjs';
import { chips, straw } from '../../support/fixtures/mulch.mjs';
import { bed } from '../../support/fixtures/planting.mjs';
import {
  canvasProps,
  act,
  button,
  choose,
  click,
  confirmDeleteAllAreas,
  openBed,
  readCatalogueAgain,
  selectArea,
  type,
  deselectBed,
} from '../../support/ui/layout-editor.mjs';

test('mulch layers belong to the selected area and save in bottom-to-top order', async () => {
  await openBed();
  await click('Add area');
  assert.equal(button('Mulch'), undefined);
  await click('Add mulch layer');
  await click('Add mulch layer');
  const area = canvasProps().plan.areas[0];
  await choose(`mulch-layer-${area.mulch[1].id}`, chips.id);
  await click('Lower: layer 2');
  const saved = globalThis.__fixture.saves.at(-1).beds[0];
  assert.deepEqual(
    saved.areaPlan.areas[0].mulch.map((layer) => layer.material.name),
    ['Wood chips', 'Straw'],
  );
  await click('Back to garden');
  await click('Edit bed');
  assert.deepEqual(canvasProps().plan, saved.areaPlan);
  await selectArea();
  await click('Remove layer 2');
  await click('Remove layer 1');
  assert.equal(globalThis.__fixture.saves.at(-1).beds[0].areaPlan.areas[0].mulch.length, 0);
});

test('area, bed and garden mulch estimates follow saved layers, overrides, resizing and copying', async () => {
  // The starter weights are those of the looks the catalogue gives the two materials.
  const bulk = { ...straw, estimateMode: 'bulk', defaultDepthCm: 5, look: 'straw' };
  const sheet = { ...chips, name: 'Cardboard', estimateMode: 'sheet', look: 'cardboard' };
  await openBed(bed, { mulchCatalogue: { types: [bulk, sheet] } });
  await click('Add area');
  for (let index = 0; index < 3; index++) await click('Add mulch layer');
  const area = canvasProps().plan.areas[0];
  const [first, second, third] = area.mulch;
  const depthField = `mulch-depth-${second.id}`;
  await choose(`mulch-layer-${third.id}`, sheet.id);
  assert.match(document.getElementById(depthField).closest('li').textContent, /Estimated amount: 100 L/);
  assert.equal(document.getElementById(`mulch-depth-${third.id}`), null);
  await click('Summary');
  const estimates = () => document.querySelector('section[aria-label="Mulch estimates"]');
  const totals = () =>
    [...estimates().querySelectorAll('dl > div')].map((row) => [
      row.querySelector('dt').textContent,
      row.querySelector('dd').textContent,
    ]);
  assert.deepEqual(totals(), [
    ['Cardboard', '2 m² · 1 kg'],
    ['Straw', '200 L · 8 kg'],
  ]);
  const types = () => document.querySelector('section[aria-label="Mulch"]');
  assert.equal(types().textContent, 'MulchThe whole bed is mulched with straw and cardboard.');

  await selectArea(area.id);
  const writes = globalThis.__fixture.saves;
  const savedBeforeInvalid = writes.length;
  await type(depthField, '-1');
  assert.equal(writes.length, savedBeforeInvalid);
  assert.equal(document.getElementById(depthField).getAttribute('aria-invalid'), 'true');
  await type(depthField, '2.5');
  assert.equal(writes.at(-1).beds[0].areaPlan.areas[0].mulch[1].depthCm, 2.5);
  await type(depthField, '');
  assert.equal(writes.at(-1).beds[0].areaPlan.areas[0].mulch[1].depthCm, undefined);
  await click('Undo');
  assert.equal(document.getElementById(depthField).value, '2.5');
  const weightField = `mulch-weight-${second.id}`;
  const writesBeforeInvalidWeight = writes.length;
  await type(weightField, '-1');
  assert.equal(writes.length, writesBeforeInvalidWeight);
  assert.equal(document.getElementById(weightField).getAttribute('aria-invalid'), 'true');
  await type(weightField, '61');
  assert.equal(writes.at(-1).beds[0].areaPlan.areas[0].mulch[1].weightPerUnit, 61);
  await choose(`mulch-layer-${second.id}`, sheet.id);
  assert.equal(writes.at(-1).beds[0].areaPlan.areas[0].mulch[1].depthCm, undefined);
  assert.equal(writes.at(-1).beds[0].areaPlan.areas[0].mulch[1].weightPerUnit, undefined);
  await click('Undo');
  assert.equal(document.getElementById(depthField).value, '2.5');
  await act(async () => canvasProps().handlers.onBounds(area.id, { xCm: 0, yCm: 0, widthCm: 100, lengthCm: 100 }));
  await click('Back to garden');
  await click('Edit bed');
  await selectArea();
  assert.equal(document.getElementById(depthField).value, '2.5');
  assert.equal(document.getElementById(weightField).value, '61');
  await click('Summary');
  assert.deepEqual(totals(), [
    ['Cardboard', '1 m² · 0.5 kg'],
    ['Straw', '75 L · 3.5 kg'],
  ]);

  await click('Back to garden');
  for (const key of ['c', 'v'])
    await act(async () =>
      window.dispatchEvent(
        new window.KeyboardEvent('keydown', { key, ctrlKey: true, bubbles: true, cancelable: true }),
      ),
    );
  await deselectBed();
  await click('Summary');
  assert.equal(estimates(), null);
  assert.match(types().textContent, /^MulchCardboard2 m² · 1 kgAll the bedsStraw150 L · 7\.1 kgAll the beds/);
  assert.equal(writes.at(-1).beds[1].areaPlan.areas[0].mulch[1].depthCm, 2.5);
  assert.notEqual(writes.at(-1).beds[1].areaPlan.areas[0].mulch[0].id, first.id);
});

const [strawOnly, chipsOnly] = [[straw], [chips]];

for (const [name, mulches, sentences, listed] of [
  ['one type everywhere', [strawOnly, [straw, straw], strawOnly], ['The whole bed is mulched with straw.'], []],
  [
    'one type everywhere and another in some areas',
    [[straw, chips], strawOnly, [chips, straw]],
    ['The whole bed is mulched with straw.'],
    ['Wood chips: areas 1 and 3'],
  ],
  ['an area with none', [strawOnly, [], strawOnly, chipsOnly], [], ['Straw: areas 1 and 3', 'Wood chips: area 4']],
  ['no mulch at all', [[], []], ['No area is mulched.'], []],
]) {
  test(`the bed summary groups its areas by mulch: ${name}`, async () => {
    const strips = mulches.map((materials, index) =>
      rows({
        id: `area-${index}`,
        yCm: index * 40,
        lengthCm: 40,
        mulch: materials.map((material, layer) => ({ id: `${index}-${layer}`, material })),
      }),
    );
    await openBed({ ...bed, areaPlan: areaPlan(...strips) });
    await click('Summary');
    const section = document.querySelector('section[aria-label="Mulch"]');
    const texts = (selector) => [...section.querySelectorAll(selector)].map((item) => item.textContent);
    assert.deepEqual([texts('p'), texts('li')], [sentences, listed]);
  });
}

test('a layer starts with the weight of the look its material has in the catalogue, whatever its name says', async () => {
  const depth = { estimateMode: 'bulk', defaultDepthCm: 5 };
  const named = { ...straw, ...depth, look: 'other' };
  const looking = { ...chips, name: 'Golden cover', ...depth, look: 'straw' };
  await openBed(bed, { mulchCatalogue: { types: [named, looking] } });
  await click('Add area');
  await click('Add mulch layer');
  await click('Add mulch layer');
  const [first, second] = canvasProps().plan.areas[0].mulch;
  await choose(`mulch-layer-${second.id}`, looking.id);
  const weight = (layer) => document.getElementById(`mulch-weight-${layer.id}`);
  assert.equal(weight(first).placeholder, '', 'a material named Straw that looks like nothing known has none');
  assert.equal(weight(second).placeholder, '40');
  assert.match(weight(first).closest('li').textContent, /Estimated amount: 100 LWeight estimate needs a density/);
  assert.match(weight(second).closest('li').textContent, /Estimated amount: 100 L · 4 kg/);
});

test('an older custom mulch layer can adopt an updated catalogue default explicitly', async () => {
  const layers = [{ id: 'legacy-straw', material: straw }];
  const savedArea = rows({ mulch: layers });
  await openBed(
    { ...bed, areaPlan: areaPlan(savedArea) },
    {
      mulchCatalogue: { types: [{ ...straw, estimateMode: 'bulk', defaultDepthCm: 6, version: 2 }] },
    },
  );
  await click('Summary');
  assert.match(document.querySelector('section[aria-label="Mulch estimates"]').textContent, /1 layer needs a depth/);
  await selectArea(savedArea.id);
  await click('Use current catalogue settings');
  const savedLayer = globalThis.__fixture.saves.at(-1).beds[0].areaPlan.areas[0].mulch[0];
  assert.equal(savedLayer.material.defaultDepthCm, 6);
  assert.equal(savedLayer.material.version, 1);
  assert.equal(savedLayer.depthCm, undefined);
  assert.equal(button('Use current catalogue settings'), undefined, "once taken, the settings are the catalogue's");
});

test("a layer whose settings are the catalogue's offers none, and one whose material left the catalogue keeps it", async () => {
  const layers = [
    { id: 'current-straw', material: { ...straw, estimateMode: 'bulk', defaultDepthCm: 6 } },
    { id: 'old-chips', material: chips },
  ];
  const savedArea = rows({ mulch: layers });
  await openBed(
    { ...bed, areaPlan: areaPlan(savedArea) },
    { mulchCatalogue: { types: [{ ...straw, estimateMode: 'bulk', defaultDepthCm: 6, version: 2 }] } },
  );
  await selectArea(savedArea.id);
  assert.equal(button('Use current catalogue settings'), undefined);
  const material = document.getElementById('mulch-layer-old-chips');
  assert.equal(material.value, chips.id);
  assert.deepEqual(
    [...material.options].map((option) => option.textContent),
    ['Wood chips (saved reference)', 'Straw'],
  );
  assert.deepEqual(
    [...document.getElementById('mulch-layer-current-straw').options].map((option) => option.textContent),
    ['Straw'],
  );
  await choose('mulch-layer-old-chips', straw.id);
  assert.equal(globalThis.__fixture.saves.at(-1).beds[0].areaPlan.areas[0].mulch[1].material.id, straw.id);
});

test('Add mulch layer waits for a material', async () => {
  await openBed(undefined, { mulchCatalogue: { types: [] } });
  await click('Add area');
  assert.equal(button('Add mulch layer').disabled, true);
});

test('Add mulch layer stops at eight layers', async () => {
  await openBed();
  await click('Add area');
  for (let count = 0; count < 8; count++) await click('Add mulch layer');
  assert.equal(canvasProps().plan.areas[0].mulch.length, 8);
  assert.equal(button('Add mulch layer').disabled, true);
});

test('broadcast areas support mulch, resizing and independent area identities', async () => {
  await openBed();
  await click('Add area');
  await choose('area-kind', 'broadcast');
  await type('broadcast-density', '10');
  await click('Add mulch layer');
  const id = canvasProps().plan.areas[0].id;
  await act(async () => canvasProps().handlers.onBounds(id, { xCm: 0, yCm: 0, widthCm: 50, lengthCm: 100 }));
  await click('Add area');
  await choose('area-kind', 'broadcast');
  await type('broadcast-density', '10');
  await click('Add mulch layer');
  const second = canvasProps().plan.areas[1];
  await act(async () => canvasProps().handlers.onBounds(second.id, { xCm: 0, yCm: 0, widthCm: 50, lengthCm: 100 }));
  assert.deepEqual(canvasProps().plan.areas[1], second, 'overlap is rejected');
  await act(async () => canvasProps().handlers.onBounds(id, { xCm: 1, yCm: 0, widthCm: 50, lengthCm: 100 }));
  assert.equal(canvasProps().plan.areas[0].xCm, 0);
  const saved = globalThis.__fixture.saves.at(-1).beds[0].areaPlan;
  assert.equal(saved.areas[0].kind, 'broadcast');
  assert.equal(saved.areas[0].mulch.length, 1);
  assert.notEqual(saved.areas[0].mulch[0].id, saved.areas[1].mulch[0].id);
});

test('automatic crop labels and attached mulch survive reference refresh and reopening', async () => {
  await openBed();
  await click('Add area');
  await choose('area-kind', 'broadcast');
  await type('broadcast-density', '10');
  assert.equal(document.getElementById('area-name'), null);
  await click('Add mulch layer');
  await readCatalogueAgain();
  assert.match(document.getElementById('selected-area-name').textContent, /Type A/);
  await click('Back to garden');
  await click('Edit bed');
  await selectArea();
  assert.equal(document.getElementById('area-name'), null);
  assert.match(document.getElementById('selected-area-name').textContent, /Type A/);
  assert.equal(canvasProps().plan.areas[0].mulch.length, 1);
});

test('bed dimensions resize mulch areas and removal clears the area and its layers together', async () => {
  await openBed({ ...bed, areaPlan: areaPlan(rows({ mulch: [{ id: 'layer-a', material: straw }] })) });
  await click('Settings');
  await type('bed-width', '95');
  await click('Save bed');
  assert.equal(canvasProps().plan.areas[0].widthCm, 95);
  assert.equal(globalThis.__fixture.saves.at(-1).beds[0].areaPlan.areas[0].widthCm, 95);
  await selectArea();
  await click('Remove selected area');
  assert.equal(globalThis.__fixture.saves.at(-1).beds[0].areaPlan.areas.length, 0);
});

test('changing planting method keeps bounds, purpose and mulch while clearing the whole plan removes all areas', async () => {
  await openBed();
  await click('Add area');
  await click('Add mulch layer');
  await choose('area-purpose', 'green_manure');
  await type('broadcast-density', '10');
  const saved = globalThis.__fixture.saves.at(-1).beds[0].areaPlan.areas[0];
  assert.equal(saved.kind, 'broadcast');
  assert.equal(saved.purpose, 'green_manure');
  assert.equal(saved.mulch.length, 1);
  assert.equal(saved.widthCm, bed.widthCm);
  await act(async () => canvasProps().selection.onSelect(null));
  await click('Delete all areas');
  await confirmDeleteAllAreas();
  assert.equal(globalThis.__fixture.saves.at(-1).beds[0].areaPlan.areas.length, 0);
});

test('a failing mulch load says so, offers Retry beside it and keeps the plan message', async () => {
  await openBed(bed, { mulchLoadError: true });
  const bar = () => document.querySelector('[data-testid="bed-notice"]');
  assert.match(bar().textContent, /Could not connect\. Check your connection and try again\./);
  assert.ok([...bar().querySelectorAll('button')].some((item) => item.textContent === 'Retry references'));
  await click('Add area');
  await selectArea();
  await type('planting-row-count', '60');
  assert.match(bar().textContent, /Could not connect\. Check your connection and try again\./);
  assert.match(bar().textContent, /does not fit/);
});
