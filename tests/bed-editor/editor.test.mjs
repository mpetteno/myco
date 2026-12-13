import { patternArea, patternPlan } from '../planting/pattern-fixtures.mjs';
import { broadcast, areaPlan, rows } from '../planting/area-fixtures.mjs';
import { after, afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { loadEditor, cleanupEditor } from './helpers.mjs';
import { bed, plan, planV3, areaV2, snapshot, planV5 } from '../planting/fixtures.mjs';
import { straw, chips, mulchArea, mulchPlan } from '../mulch/fixtures.mjs';

const dom = new JSDOM('<!doctype html><div id="root"></div>', { url: 'http://localhost/' });
for (const key of ['window', 'document', 'HTMLElement', 'Element', 'HTMLInputElement', 'HTMLSelectElement', 'Event', 'MouseEvent', 'KeyboardEvent'])
  globalThis[key] = dom.window[key];
window.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','');};
window.HTMLDialogElement.prototype.close=function(){this.removeAttribute('open');};
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const { act, createElement } = await import('react');
const { createRoot } = await import('react-dom/client');
const { CatalogueTranslationsProvider,useCatalogueTranslations,DeleteGardenDialog,GardenSharingPanel,I18nProvider,useBedEditor,GardenPage, GardenGrid, plantingDraftKey, BedResizeHandles, canResizePlantingArea, AreaCanvasInfo, BedShape, PlantEntryForm, WorkspaceNavigation, useWorkspaceNavigation } = await loadEditor();
let root, renderEditorLocale, currentTranslations;
function TranslationCapture() { currentTranslations = useCatalogueTranslations(); return null; }
afterEach(async () => { if (root) await act(async () => root.unmount()); root = null; });
after(() => { dom.window.close(); cleanupEditor(); });
const button = (label) => [...document.querySelectorAll('button')].find((item) => !item.closest('[hidden]') && (item.textContent.trim() === label || item.getAttribute('aria-label') === label));
const click = async (label) => {
  if (['Summary', 'Calendar', 'Add bed', 'Garden settings'].includes(label) && !button(label) && !document.querySelector('[data-testid="bed-canvas"]')) {
    await act(async () => globalThis.__gardenCanvas.onSelect(null));
    if (label === 'Garden settings') await act(async () => button('More').click());
  }
  if (label.startsWith('View completed event:') && !button(label) && button('All dates')) await act(async()=>button('All dates').click());
  const item = button(label); assert.ok(item, `Missing button: ${label}`); assert.equal(item.disabled, false, `${label} is disabled`); await act(async () => item.click());
};
async function type(id, value) {
  const input = document.getElementById(id); assert.ok(input);
  await act(async () => {
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(input, value);
    input.dispatchEvent(new window.Event('input', { bubbles: true }));
  });
}
async function choose(id, value) {
  const input = document.getElementById(id); assert.ok(input);
  await act(async () => { input.value = value; input.dispatchEvent(new window.Event('change', { bubbles: true })); });
}
async function selectArea(id = globalThis.__editorCanvas.selectedId ?? globalThis.__editorCanvas.plan.areas[0]?.id) {
  assert.ok(id, 'The fixture needs an area to select on the bed');
  await act(async () => globalThis.__editorCanvas.onSelect(id));
}
async function refreshAreaReferences() {
  await click('Settings');
  await act(async () => document.querySelector('#bed-inspector summary').click());
  await click('Refresh area references');
  await selectArea();
}
async function confirmDeleteAllAreas() {
  const dialog = [...document.querySelectorAll('dialog[open]')].at(-1);
  const confirm = [...dialog.querySelectorAll('button')].find((item) => item.textContent === 'Delete all areas');
  assert.ok(confirm);
  await act(async () => confirm.click());
}
async function openBed(currentBed = bed, options = {}) {
  globalThis.__editorFixture = { saves: [], save: async () => {}, seedMixtures: [{ id: 'default-mix', name: 'Demo mixture', notes: 'Fixture', version: 1, components: [{ plantTypeId: 'type-a', cultivarId: null, percentage: 100 }] }], mulchCatalogue: { isAdmin: false, types: [straw, chips] }, catalogue: { isAdmin: false,
    families: [{ id: 'family-a', name: 'Family A', notes: '', version: 1, plantSpacingCm: 30, rowSpacingCm: 40 }],
    plants: [{ id: 'type-a', familyId: 'family-a', name: 'Type A', notes: '', version: 1, plantSpacingCm: null, rowSpacingCm: null }], rules: [] }, ...options };
  root = createRoot(document.getElementById('root'));
  const editorPage = createElement(GardenPage, {
    user: { id: 'owner-a' }, garden: { id: 'garden-a', ownerId: 'owner-a', name: 'Garden',
      dimensions: { widthCm: 500, lengthCm: 500 }, beds: [currentBed,...(options.otherBeds??[])], version: 1, updatedAt: '2026-01-01', location: options.location },
    onSaved: () => {}, onChooseGardens: () => {}, pickerOpen: false, onReload: options.onReload ?? (async () => {}), onDiscardChanges: () => {},
    onOpenCalendar: options.onOpenCalendar, onDeleteGarden: options.onDeleteGarden,
  });
  renderEditorLocale = async (locale) => act(async () => root.render(createElement(I18nProvider, { locale }, options.translationData ? createElement(CatalogueTranslationsProvider, { userId: 'owner-a', initial: options.translationData }, createElement(TranslationCapture), editorPage) : editorPage)));
  await renderEditorLocale(options.locale ?? 'en');
  await click('Select fixture bed'); await click(options.locale?.startsWith('it') ? 'Modifica proda' : 'Edit bed');
  if (options.selectArea !== false && globalThis.__editorCanvas.plan.areas.length) await selectArea();
}

test('Edit bed opens a dedicated non-modal screen and its controls keep the drawing mounted', async () => {
  await openBed();
  assert.ok(document.querySelector('main [data-testid="bed-canvas"]'));
  assert.equal(document.querySelector('dialog'), null);
  assert.equal(document.querySelector('h1').textContent, bed.name);
  assert.equal(document.activeElement, document.querySelector('h1'));
  const rail = button('Resize area').parentElement.parentElement;
  assert.ok(rail.contains(button('Add area')));
  assert.ok(rail.contains(button('Settings')));
  await click('Settings');
  assert.ok(document.getElementById('bed-name'));
  assert.ok(document.getElementById('bed-inspector').classList.contains('lg:border-l'));
  assert.ok(document.querySelector('[data-testid="bed-canvas"]'));
  await click('Summary');
  assert.ok(document.querySelector('aside[aria-label="Bed summary"]').classList.contains('lg:border-l'));
  assert.equal(document.querySelector('input[type="checkbox"]'),null);
  assert.ok(document.querySelector('[data-testid="bed-canvas"]'));
  await click('Back to garden');
  assert.ok(button('Select fixture bed'));
});

test('valid bed edits autosave by default, while incomplete fields protect navigation and reload', async () => {
  await openBed(); await click('Add area');
  assert.equal(button('Apply plan'), undefined);
  assert.equal(globalThis.__editorFixture.saves.length, 1);
  assert.doesNotMatch(document.body.textContent, /All changes saved|Saving…/);
  await type('planting-plant-spacing', '');
  const warning = new window.Event('beforeunload', { cancelable: true }); window.dispatchEvent(warning);
  assert.equal(warning.defaultPrevented, true);
  await click('Back to garden');
  assert.ok(document.querySelector('section[aria-label="Unapplied area changes"]'));
  assert.equal(document.querySelector('dialog'), null);
  await click('Keep editing'); assert.match(document.body.textContent, /Check planting area dimensions and spacing/);
  await click('Back to garden'); await click('Discard and return');
  assert.ok(button('Select fixture bed')); assert.equal(globalThis.__editorFixture.saves.length, 1);
  await click('Edit bed'); assert.equal(globalThis.__editorCanvas.plan.areas[0].plantSpacingCm,30);
});

test('returning from the bed editor waits for its pending automatic save', async () => {
  await openBed();
  let complete;
  globalThis.__editorFixture.save = () => new Promise((resolve) => { complete = resolve; });
  await click('Add area');
  assert.equal(globalThis.__editorFixture.saves[0].beds[0].areaPlan.areas.length, 1);
  assert.ok(document.querySelector('[data-testid="bed-canvas"]'));
  await click('Back to garden');
  assert.ok(document.querySelector('[data-testid="bed-canvas"]'), 'pending save keeps the editor visible');
  await act(async () => complete());
  assert.ok(button('Select fixture bed'));
});

test('failed automatic saves keep the editor and its latest data available for retry', async () => {
  await openBed();
  globalThis.__editorFixture.save = async () => { throw Error('Offline fixture'); };
  await click('Add area'); await type('planting-row-count','3');await click('Back to garden');
  assert.ok(document.querySelector('[data-testid="bed-canvas"]'));
  assert.match(document.body.textContent, /not saved|Check your connection/);
  globalThis.__editorFixture.save = async () => {};
  await click('Retry save');
  assert.equal(globalThis.__editorFixture.saves.at(-1).beds[0].areaPlan.areas[0].rowCount, 3);
  await click('Back to garden');assert.ok(button('Edit bed'));
});

test('garden Delete and Backspace shortcuts stay inactive while editing a bed', async () => {
  await openBed();
  await act(async () => {
    window.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Delete', bubbles: true }));
    window.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Backspace', bubbles: true }));
  });
  assert.ok(document.querySelector('[data-testid="bed-canvas"]'));
  assert.equal(globalThis.__editorFixture.saves.length, 0);
});

test('bed name and size save atomically with resized areas and reject insufficient plant space', async () => {
  await openBed(); await click('Settings'); await type('bed-name', 'Renamed bed'); await click('Save bed');
  assert.equal(document.querySelector('h1').textContent, 'Renamed bed');
  assert.equal(globalThis.__editorFixture.saves[0].beds[0].name, 'Renamed bed');
  await click('Add area'); await click('Settings'); await type('bed-width', '95'); await click('Save bed');
  assert.equal(globalThis.__editorFixture.saves.at(-1).beds[0].areaPlan.areas[0].widthCm, 95);
  assert.equal(globalThis.__editorCanvas.plan.areas[0].widthCm, 95);
  const count = globalThis.__editorFixture.saves.length;
  await type('bed-width', '30'); await click('Save bed');
  assert.match(document.body.textContent, /more space/); assert.equal(globalThis.__editorFixture.saves.length, count);
});

test('refreshing planting references preserves the draft without offering catalogue management', async () => {
  await openBed(); await click('Add area'); await selectArea();
  assert.equal(button('Plant catalogue'), undefined);
  await refreshAreaReferences();
  assert.equal(globalThis.__editorFixture.saves.at(-1).beds[0].areaPlan.areas.length, 1);
  await selectArea(); await click('Remove selected area');
  assert.equal(globalThis.__editorFixture.saves.at(-1).beds[0].areaPlan.areas.length, 0);
  assert.ok(document.querySelector('[data-testid="bed-canvas"]'));
});

test('dirty comparison tracks planting choices while ignoring refreshed companion notes', () => {
  const original = plan();
  assert.equal(plantingDraftKey(original), plantingDraftKey({ ...original, advice: [{ firstAreaId: 'area-a', secondAreaId: 'area-a', relationship: 'caution', notes: 'Refreshed advice' }] }));
  assert.notEqual(plantingDraftKey(original), plantingDraftKey({ ...original, areas: [{ ...original.areas[0], plantSpacingCm: 10 }] }));
  assert.notEqual(plantingDraftKey(original), plantingDraftKey({ ...original, areas: [{ ...original.areas[0], plant: { ...snapshot, typeVersion: 2 } }] }));
  assert.equal(plantingDraftKey(undefined), plantingDraftKey({ ...original, areas: [] }));
});

test('each area has its own saved direction and row count, defaulting to the longer bed side', async () => {
  await openBed({ ...bed, widthCm: 300, lengthCm: 100 }); await click('Add area');
  assert.equal(document.getElementById('planting-area-direction').value, 'width');
  assert.equal(document.getElementById('planting-row-count').value, '2');
  assert.ok(!document.body.textContent.includes('Minimum clearances:'));
  await click('Split selected area'); await choose('planting-area-direction', 'length');
  await type('planting-row-count', '3');
  assert.equal(document.getElementById('planting-row-spacing'), null, 'row spacing is calculated in manual-count mode');
 
  const saved = globalThis.__editorFixture.saves.at(-1).beds[0].areaPlan;
  assert.equal(saved.version, 5);
  assert.equal(saved.areas[0].rowDirection, 'width'); assert.equal(saved.areas[0].rowCount, 2);
  assert.equal(saved.areas[1].rowDirection, 'length'); assert.equal(saved.areas[1].rowCount, 3);
  await type('planting-row-count', '');
  assert.ok(document.getElementById('planting-row-spacing'));
});

test('a row count can be entered even when the catalogue has no row-spacing recommendation', async () => {
  await openBed();
  globalThis.__editorFixture.catalogue.families[0].rowSpacingCm = null;
  await click('Add area'); await type('planting-row-count', '2');
  const saved = globalThis.__editorFixture.saves.at(-1).beds[0].areaPlan;
  assert.equal(saved.areas[0].rowCount, 2); assert.equal(saved.areas[0].plant.rowSpacingCm, null);
});

test('bed grid repeats every 5 cm and remains transparent above planting-area fills in both themes', async () => {
  const prototype = window.HTMLCanvasElement.prototype;
  const original = prototype.getContext, previousMatrix = globalThis.DOMMatrix;
  let fills = 0, strokes = 0, scale;
  prototype.getContext = () => ({ fillRect() { fills++; }, strokeRect() { strokes++; } });
  globalThis.DOMMatrix = class { scale(value) { scale = value; return this; } };
  try {
    root = createRoot(document.getElementById('root'));
    for (const dark of [false, true]) {
      await act(async () => root.render(createElement(GardenGrid, { widthCm: 100, lengthCm: 200, pixelsPerCm: 1, dark, surface: 'bed' })));
      assert.equal(globalThis.__gridShape.listening, false);
      let destination;
      globalThis.__gridShape.sceneFunc({ createPattern: () => ({ setTransform() {} }), setAttr() {}, fillRect(...values) { destination = values; } });
      assert.equal(scale, 5 / 64); assert.deepEqual(destination, [0, 0, 100, 200]);
    }
    assert.equal(fills, 0, 'bed overlay does not repaint the soil or areas'); assert.equal(strokes, 2);
  } finally { prototype.getContext = original; globalThis.DOMMatrix = previousMatrix; }
});

test('area resize commits balance borders, compress rows, reject cropping and keep warnings advisory', async () => {
  await openBed(); await click('Add area'); await type('planting-row-count', '3');
  const id = globalThis.__editorCanvas.plan.areas[0].id;
  await act(async () => globalThis.__editorCanvas.onBounds(id, { xCm: 0, yCm: 0, widthCm: 80, lengthCm: 200 }));
  assert.match(document.body.textContent, /Row gaps reach 25 cm/);
  assert.doesNotMatch(document.body.textContent, /All changes saved|Saving…/);
  await act(async () => globalThis.__editorCanvas.onBounds(id, { xCm: 0, yCm: 0, widthCm: 35, lengthCm: 200 }));
  assert.equal(globalThis.__editorCanvas.plan.areas[0].widthCm, 80);
 
  assert.equal(globalThis.__editorFixture.saves.at(-1).beds[0].areaPlan.areas[0].widthCm, 80);
});

test('drag handles restore the last fitting geometry instead of letting rows lose their margins', async () => {
  const area = areaV2({ rowCount: 3 });
  const draft = planV3({ areas: [area] });
  const rectangle = { ...area, name: 'Area fixture' };
  const previews = [], commits = [];
  globalThis.__resizeHandles = [];
  root = createRoot(document.getElementById('root'));
  await act(async () => root.render(createElement(BedResizeHandles, { bed: rectangle, beds: [rectangle], garden: bed,
    pixelsPerCm: 1, onPreview: (value) => previews.push(value), onCommit: (value) => commits.push(value),
    canResize: (value) => canResizePlantingArea(draft, area, value, bed) })));
  const handle = globalThis.__resizeHandles.find((item) => item.x === 100 && item.y === 100);
  assert.ok(handle);
  const node = { value: { x: 80, y: 100 }, x() { return this.value.x; }, y() { return this.value.y; }, position(value) { this.value = value; } };
  handle.onDragStart(); handle.onDragMove({ target: node });
  assert.equal(previews.at(-1).widthCm, 80);
  node.position({ x: 45, y: 100 }); handle.onDragMove({ target: node });
  assert.equal(previews.at(-1).widthCm, 80); assert.equal(node.x(), 80);
  handle.onDragEnd({ target: node }); assert.equal(commits[0].widthCm, 80);
});

test('area name and live size sit in a fixed-height information bar with a text warning', async () => {
  root = createRoot(document.getElementById('root'));
  const area = areaV2({ widthCm: 80, rowCount: 3 });
  await act(async () => root.render(createElement(AreaCanvasInfo, { area, index: 0, measurements: [
    { kind: 'row-gap', warning: true, distanceCm: 20, recommendedCm: 40 },
  ] })));
  assert.match(document.querySelector('header').className, /h-12/);
  assert.match(document.body.textContent, /80 × 200 cm/);
  assert.match(document.body.textContent, /closer than the catalogue recommendation/);
});

test('mulch layers belong to the selected area and save in bottom-to-top order', async () => {
  await openBed(); await click('Add area');
  assert.equal(button('Mulch'), undefined);
  await click('Add mulch layer'); await click('Add mulch layer');
  const area = globalThis.__editorCanvas.plan.areas[0];
  await choose(`mulch-layer-${area.mulch[1].id}`, chips.id); await click('Move layer 2 down');
  const saved = globalThis.__editorFixture.saves.at(-1).beds[0];
  assert.equal(saved.plantingPlan, undefined); assert.equal(saved.mulchPlan, undefined);
  assert.deepEqual(saved.areaPlan.areas[0].mulch.map((layer) => layer.material.name), ['Wood chips', 'Straw']);
  await click('Back to garden'); await click('Edit bed');
  assert.deepEqual(globalThis.__editorCanvas.plan, saved.areaPlan);
  await selectArea(); await click('Remove layer 2'); await click('Remove layer 1');
  assert.equal(globalThis.__editorFixture.saves.at(-1).beds[0].areaPlan.areas[0].mulch.length, 0);
});

test('area, bed and garden mulch estimates follow saved layers, overrides, resizing and copying', async () => {
  const bulk = { ...straw, estimateMode: 'bulk', defaultDepthCm: 5 };
  const sheet = { ...chips, name: 'Cardboard', estimateMode: 'sheet' };
  await openBed(bed, { mulchCatalogue: { isAdmin: false, types: [bulk, sheet] } });
  await click('Add area');
  for (let index = 0; index < 3; index++) await click('Add mulch layer');
  const area = globalThis.__editorCanvas.plan.areas[0];
  const [first, second, third] = area.mulch;
  const depthField = `mulch-depth-${second.id}`;
  await choose(`mulch-layer-${third.id}`, sheet.id);
  assert.match(document.getElementById(depthField).closest('li').textContent, /Estimated amount: 100 L/);
  assert.equal(document.getElementById(`mulch-depth-${third.id}`), null);
  await click('Summary');
  const estimates = () => document.querySelector('section[aria-label="Mulch estimates"]');
  const totals = () => [...estimates().querySelectorAll('dl > div')].map((row) => [row.querySelector('dt').textContent, row.querySelector('dd').textContent]);
  assert.deepEqual(totals(), [['Cardboard', '2 m² · 1 kg'], ['Straw', '200 L · 8 kg']]);
  assert.deepEqual([...estimates().querySelectorAll('ol li')].map((layer) => layer.textContent),
    ['Straw · 100 L · 4 kg', 'Straw · 100 L · 4 kg', 'Cardboard · 2 m² · 1 kg']);

  await selectArea(area.id);
  const writes = globalThis.__editorFixture.saves;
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
  await act(async () => globalThis.__editorCanvas.onBounds(area.id, { xCm: 0, yCm: 0, widthCm: 100, lengthCm: 100 }));
  await click('Back to garden'); await click('Edit bed'); await selectArea();
  assert.equal(document.getElementById(depthField).value, '2.5');
  assert.equal(document.getElementById(weightField).value, '61');
  await click('Summary');
  assert.deepEqual(totals(), [['Cardboard', '1 m² · 1 kg'], ['Straw', '75 L · 4 kg']]);

  await click('Back to garden');
  for (const key of ['c', 'v']) await act(async () => window.dispatchEvent(new window.KeyboardEvent('keydown', { key, ctrlKey: true, bubbles: true, cancelable: true })));
  await click('Summary');
  assert.deepEqual(totals(), [['Cardboard', '2 m² · 1 kg'], ['Straw', '150 L · 7 kg']]);
  assert.equal(estimates().querySelector('ol'), null);
  assert.equal(writes.at(-1).beds[1].areaPlan.areas[0].mulch[1].depthCm, 2.5);
  assert.notEqual(writes.at(-1).beds[1].areaPlan.areas[0].mulch[0].id, first.id);
});

test('an older custom mulch layer can adopt an updated catalogue default explicitly', async () => {
  const layers = [{ id: 'legacy-straw', material: straw }];
  const savedArea = rows({ mulch: layers });
  await openBed({ ...bed, areaPlan: areaPlan(savedArea) }, {
    mulchCatalogue: { isAdmin: false, types: [{ ...straw, estimateMode: 'bulk', defaultDepthCm: 6, version: 2 }] },
  });
  await click('Summary');
  assert.match(document.querySelector('section[aria-label="Mulch estimates"]').textContent, /1 layer needs a depth/);
  await selectArea(savedArea.id);
  await click('Use current catalogue settings');
  const savedLayer = globalThis.__editorFixture.saves.at(-1).beds[0].areaPlan.areas[0].mulch[0];
  assert.equal(savedLayer.material.defaultDepthCm, 6);
  assert.equal(savedLayer.material.version, 1);
  assert.equal(savedLayer.depthCm, undefined);
});

test('broadcast areas support mulch, resizing and independent area identities', async () => {
  await openBed(); await click('Add area'); await choose('area-kind', 'broadcast'); await type('broadcast-density', '10'); await click('Add mulch layer');
  const id = globalThis.__editorCanvas.plan.areas[0].id;
  await act(async () => globalThis.__editorCanvas.onBounds(id, { xCm: 0, yCm: 0, widthCm: 50, lengthCm: 100 }));
  await click('Add area'); await choose('area-kind', 'broadcast'); await type('broadcast-density', '10'); await click('Add mulch layer');
  const second = globalThis.__editorCanvas.plan.areas[1];
  await act(async () => globalThis.__editorCanvas.onBounds(second.id, { xCm: 0, yCm: 0, widthCm: 50, lengthCm: 100 }));
  assert.deepEqual(globalThis.__editorCanvas.plan.areas[1], second, 'overlap is rejected');
  await act(async () => globalThis.__editorCanvas.onBounds(id, { xCm: 1, yCm: 0, widthCm: 50, lengthCm: 100 }));
  assert.equal(globalThis.__editorCanvas.plan.areas[0].xCm, 0);
  const saved = globalThis.__editorFixture.saves.at(-1).beds[0].areaPlan;
  assert.equal(saved.areas[0].kind, 'broadcast'); assert.equal(saved.areas[0].mulch.length, 1);
  assert.notEqual(saved.areas[0].mulch[0].id, saved.areas[1].mulch[0].id);
});

test('automatic crop labels and attached mulch survive reference refresh and reopening', async () => {
  await openBed(); await click('Add area'); await choose('area-kind', 'broadcast'); await type('broadcast-density', '10');
  assert.equal(document.getElementById('area-name'), null); await click('Add mulch layer');
  await refreshAreaReferences(); assert.match(document.getElementById('selected-area-name').textContent, /Type A/);
  await click('Back to garden'); await click('Edit bed'); await selectArea();
  assert.equal(document.getElementById('area-name'), null);
  assert.match(document.getElementById('selected-area-name').textContent, /Type A/);
  assert.equal(globalThis.__editorCanvas.plan.areas[0].mulch.length, 1);
});

test('bed dimensions resize mulch areas and removal clears the area and its layers together', async () => {
  await openBed({ ...bed, mulchPlan: mulchPlan() }); await click('Settings');
  await type('bed-width', '95'); await click('Save bed');
  assert.equal(globalThis.__editorCanvas.plan.areas[0].widthCm, 95);
  assert.equal(globalThis.__editorFixture.saves.at(-1).beds[0].mulchPlan.areas[0].widthCm, 95);
  await selectArea(); await click('Remove selected area');
  assert.equal(globalThis.__editorFixture.saves.at(-1).beds[0].areaPlan.areas.length, 0);
});

test('changing planting method keeps bounds, purpose and mulch while clearing the whole plan removes all areas', async () => {
  await openBed(); await click('Add area'); await click('Add mulch layer');
  await choose('area-purpose', 'green_manure'); await type('broadcast-density', '10');
  const saved = globalThis.__editorFixture.saves.at(-1).beds[0].areaPlan.areas[0];
  assert.equal(saved.kind, 'broadcast'); assert.equal(saved.purpose, 'green_manure'); assert.equal(saved.mulch.length, 1);
  assert.equal(saved.widthCm, bed.widthCm);
  await act(async () => globalThis.__editorCanvas.onSelect(null));
  await click('Delete all areas'); await confirmDeleteAllAreas(); assert.equal(globalThis.__editorFixture.saves.at(-1).beds[0].areaPlan.areas.length, 0);
});

test('inline area focus keeps the bed page, editable panels and autosave history shared', async () => {
  await openBed(); await click('Add area'); await click('Focus area');
  const canvas = document.querySelector('[data-testid="bed-canvas"]');
  assert.ok(button('Back to garden')); assert.equal(button('Close calendar'), undefined);
  assert.equal(globalThis.__editorCanvas.cameraCommand.action, 'focus');
  const writes = globalThis.__editorFixture.saves.length;
  await click('Zoom out'); assert.equal(globalThis.__editorCanvas.cameraCommand.action, 'zoom-out');
  await click('Focus area'); assert.equal(globalThis.__editorCanvas.cameraCommand.action, 'focus');
  assert.equal(document.getElementById('bed-inspector').hidden, false, 'focus keeps the inline controls open');
  await selectArea();
  assert.equal(document.querySelector('[data-testid="bed-canvas"]'), canvas);
  assert.equal(globalThis.__editorFixture.saves.length, writes, 'view commands never save geometry');
  await type('planting-row-count', '3'); assert.equal(document.getElementById('area-name'), null); await click('Add mulch layer');
  await click('Fit bed');
  const saved = globalThis.__editorFixture.saves.at(-1).beds[0].areaPlan.areas[0];
  assert.equal(saved.rowCount, 3); assert.equal(saved.mulch.length, 1);
  assert.equal(document.querySelector('dialog'), null);
});

test('broadcast green manure calculates seed quantities, requires density and keeps mixture snapshots', async () => {
  await openBed(); await click('Add area'); await click('Focus area');
  const fixture = globalThis.__editorFixture;
  fixture.seedMixtures = [{ id: 'mix', name: 'Cover mix', notes: '', version: 1, components: [{ plantTypeId: 'type-a', cultivarId: null, percentage: 100 }] }];
  await click('Fit bed'); await refreshAreaReferences(); await click('Focus area');
  await choose('area-purpose', 'green_manure');
  const writes = fixture.saves.length;
  assert.equal(document.getElementById('area-kind'), null);
  assert.equal(fixture.saves.length, writes, 'missing density remains an unsaved draft');
  await choose('seed-mixture', 'mix'); await type('broadcast-density', '10');
  assert.equal(document.getElementById('broadcast-total').value, '20');
  assert.equal(document.getElementById('broadcast-total').readOnly, true);
  assert.equal(document.getElementById('broadcast-density-unit'), null);
  await click('Add mulch layer');
  const saved = fixture.saves.at(-1).beds[0].areaPlan.areas[0];
  assert.equal(saved.purpose, 'green_manure'); assert.equal(saved.sowing.mixture.name, 'Cover mix');
  assert.equal(saved.sowing.mixture.components[0].plant.name, 'Type A'); assert.equal(saved.mulch.length, 1);
  fixture.seedMixtures[0].name = 'Changed catalogue name'; await click('Fit bed'); await refreshAreaReferences(); await click('Focus area');
  assert.equal(globalThis.__editorCanvas.plan.areas[0].sowing.mixture.name, 'Cover mix');
  await type('broadcast-density', ''); await click('Fit bed'); await click('Back to garden');
  assert.match(document.body.textContent, /could not be saved/); await click('Discard and return');
});

test('broadcast crops use grams per square metre without a unit selector and quantities follow resizing', async () => {
  await openBed(); await click('Add area'); await choose('area-kind', 'broadcast');
  assert.equal(document.getElementById('broadcast-density-unit'), null);
  assert.ok(document.body.textContent.includes('g/m²'));
  assert.ok(!document.body.textContent.includes('Seeds per m²'));
  await type('broadcast-density', '50.5');
  const saved = globalThis.__editorFixture.saves.at(-1).beds[0].areaPlan.areas[0];
  assert.equal(saved.densityUnit, 'g_m2');
  assert.equal(saved.density, 50.5);
  assert.equal(document.getElementById('broadcast-total').value, '101');
  const area = globalThis.__editorCanvas.plan.areas[0];
  await act(async () => globalThis.__editorCanvas.onBounds(area.id, { ...area, widthCm: 50 }));
  assert.equal(document.getElementById('broadcast-total').value, '51');
  await click('Summary'); assert.match(document.body.textContent, /Broadcast sowing/); assert.match(document.body.textContent, /51 g/);
  await click('Back to garden'); await click('Summary');
  assert.match(document.querySelector('aside[aria-label="Garden summary"]').textContent, /51 g/);
});

test('editor calendar preserves invalid drafts, filters other beds activities and retains old record geometry',async()=>{
  await openBed(); await click('Add area'); await type('planting-plant-spacing',''); await click('Calendar');
  assert.ok(document.querySelector('[aria-label="Editor calendar"]'));assert.equal(button('Close calendar'),undefined);await click('Calendar');
  assert.equal(document.getElementById('planting-plant-spacing').value,'');
  assert.equal(button('Apply plan'),undefined);
  const old={...bed,plantingPlan:planV3({areas:[areaV2({rowCount:3})]})};
  globalThis.__editorFixture.historyEvents=[{id:'layout-old',gardenId:'garden-a',order:1,date:'2026-01-01',title:'Old layout',notes:'',recordedAt:'2026-01-01T12:00:00Z',sourceVersion:1,actorId:'owner-a',kind:'layout',status:'completed',document:{name:'Garden',dimensions:{widthCm:500,lengthCm:500},beds:[old]}},
    {id:'planned:other',bedId:'other-bed',kind:'planting',status:'planned',date:'2026-02-01',order:2,title:'Other bed',notes:'',recordedAt:'2026-02-01T12:00:00Z'}];
  await click('Calendar');
  assert.equal(button('View planned event: Other bed'),undefined);
  await click('View completed event: Old layout'); assert.equal(globalThis.__editorCanvas.readOnly,true);
  assert.equal(globalThis.__editorCanvas.plan.version,3,'historical geometry is never upgraded to the editable format');
  assert.equal(globalThis.__editorCanvas.plan.areas[0].rowCount,3);
  await click('Calendar'); assert.ok(button('Add area'));
  assert.equal(globalThis.__editorFixture.saves.length,1);
});

test('recording a bed checkpoint keeps its autosaved plan unchanged and is visible in bed history',async()=>{
  await openBed();
  const fixture=globalThis.__editorFixture;
  fixture.historyDocument={name:'Garden',dimensions:{widthCm:500,lengthCm:500},beds:[bed]};
  await click('Add area');const saved=structuredClone(fixture.saves.at(-1));
  await click('Calendar');await click('Record bed changes');await type('activity-title','Planted this bed');
  await act(async()=>document.getElementById('activity-confirm').click());await click('Record bed changes');
  await click('View completed event: Planted this bed');await click('Delete history entry');await click('Delete entry');
  assert.equal(fixture.historyEvents.length,0);
  await click('Calendar');assert.equal(globalThis.__editorCanvas.plan.areas.length,1);
  assert.deepEqual(fixture.saves.at(-1),saved);assert.equal(button('Apply plan'),undefined);
});

test('expanding a focused area autosaves the changed neighbour in the same garden revision',async()=>{
  await openBed();await click('Add area');await click('Split selected area');
  const fixture=globalThis.__editorFixture;
  const [first,second]=globalThis.__editorCanvas.plan.areas;
  await selectArea(first.id);await click('Focus area');
  const writes=fixture.saves.length,version=fixture.currentGarden.version;
  await act(async()=>globalThis.__editorCanvas.onBounds(first.id,{...first,lengthCm:120}));
  assert.equal(fixture.saves.length,writes+1);
  assert.equal(fixture.currentGarden.version,version+1);
  const saved=fixture.saves.at(-1).beds[0].areaPlan.areas;
  assert.equal(saved[0].lengthCm,120);assert.equal(saved[1].yCm,120);assert.equal(saved[1].lengthCm,80);
  assert.equal(saved[1].rowCount,second.rowCount);
  await act(async()=>globalThis.__editorCanvas.onBounds(first.id,{...first,lengthCm:175}));
  assert.equal(fixture.saves.length,writes+1,'a neighbour with no room for plants rejects the whole resize');
  await click('Fit bed');await click('Back to garden');await click('Edit bed');
  assert.deepEqual(globalThis.__editorCanvas.plan.areas,saved);
});

test('browsing the calendar preserves invalid fields and does not autosave an older format',async()=>{
  const old={...bed,plantingPlan:planV3({areas:[areaV2({rowCount:2})]})};
  await openBed(old);const fixture=globalThis.__editorFixture;
  assert.equal(fixture.saves.length,0);
  await selectArea();await type('planting-plant-spacing','');
  await click('Calendar');
  await click('Calendar');
  assert.equal(fixture.saves.length,0);
  assert.equal(document.getElementById('planting-plant-spacing').value,'');
  await type('planting-plant-spacing','30');await type('planting-row-count','3');
  assert.equal(fixture.saves.length,1);
  assert.equal(fixture.saves[0].beds[0].areaPlan.version,5);
});


test('desktop double-click opens any selected area in the shared editor', async () => {
  await openBed(); await click('Back to garden');
  await act(async () => globalThis.__gardenCanvas.onEditBed(bed.id));
  await click('Add area'); const id = globalThis.__editorCanvas.plan.areas[0].id;
  await act(async () => { globalThis.__editorCanvas.onSelect(id); globalThis.__editorCanvas.onOpenArea({ kind: 'planting', id }); });
  assert.ok(button('Back to garden')); await choose('area-kind', 'broadcast'); await type('broadcast-density', '10'); await click('Add mulch layer');
  assert.equal(globalThis.__editorCanvas.cameraCommand.targetId, id);
  assert.equal(globalThis.__editorCanvas.plan.areas[0].kind, 'broadcast');
});

test('the Konva bed surface opens on double-click and allows explicit read-only navigation without dragging',async()=>{
  root=createRoot(document.getElementById('root'));let opened=0;
  const props={bed,dark:false,garden:{widthCm:500,lengthCm:500},beds:[bed],onMove(){},selected:false,onSelect(){},
    onOpen(){opened++;},onMovingChange(){},onMovePreview(){},pixelsPerCm:1};
  await act(async()=>root.render(createElement(BedShape,props)));
  assert.equal(globalThis.__shapeGroup.onDblTap,undefined,'touch keeps the existing explicit editor buttons');
  await act(async()=>globalThis.__shapeGroup.onDblClick());assert.equal(opened,1);
  await act(async()=>root.render(createElement(BedShape,{...props,readOnly:true})));
  await act(async()=>globalThis.__shapeGroup.onDblClick());assert.equal(opened,1);
  await act(async()=>root.render(createElement(BedShape,{...props,readOnly:true,allowReadOnlyOpen:true})));
  assert.equal(globalThis.__shapeGroup.draggable,false);
  await act(async()=>globalThis.__shapeGroup.onDblClick());assert.equal(opened,2);
});

test('area fields reset independently, omit orientation sizes and automatic-count wording, and use a red removal button',async()=>{
  await openBed();await click('Add area');
  assert.deepEqual([...document.getElementById('planting-area-direction').options].map(item=>item.textContent),['Along bed length','Along bed width']);
  assert.ok(!document.body.textContent.includes('empty = automatic'));
  assert.equal(button('Use current catalogue spacing'),undefined);
  assert.match(button('Remove selected area').className,/bg-red-700/);
  await type('planting-row-count','4');await type('planting-plant-spacing','10');
  await click('Reset number of rows');
  assert.equal(document.getElementById('planting-row-count').value,'2');
  assert.equal(document.getElementById('planting-plant-spacing').value,'10');
  await click('Focus area');await click('Reset plant spacing');
  assert.equal(document.getElementById('planting-plant-spacing').value,'30');
  assert.equal(globalThis.__editorFixture.saves.at(-1).beds[0].areaPlan.areas[0].rowCount,2);
});

test('the plant-type catalogue form loads, validates and submits its border-distance property',async()=>{
  root=createRoot(document.getElementById('root'));const saved=[];
  const families=[{id:'family-a',name:'Family'}];
  const render=kind=>act(async()=>root.render(createElement(PlantEntryForm,{key:kind,kind,families,onSave:async details=>{saved.push(details);},onCancel(){}})));
  await render('plant');assert.equal(document.getElementById('catalogue-border-distance').value,'15');
  await type('catalogue-entry-name','Lettuce');await choose('catalogue-family','family-a');await type('catalogue-border-distance','12');await act(async()=>document.querySelector('form').dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true})));
  assert.equal(saved.length,0);assert.match(document.body.textContent,/steps of 5 cm/);
  await type('catalogue-border-distance','25');await click('Save entry');assert.equal(saved[0].borderDistanceCm,25);
  await render('family');assert.equal(document.getElementById('catalogue-border-distance'),null);
});

test('switching palette preserves selected areas and incomplete edits without saving a garden change',async()=>{
  await openBed();await click('Add area');await type('planting-row-count','3');await type('planting-plant-spacing','');
  const fixture=globalThis.__editorFixture,writes=fixture.saves.length,id=globalThis.__editorCanvas.selectedId;
  const toggle=button('Switch to light mode')??button('Switch to dark mode');assert.ok(toggle);
  const previous=document.documentElement.dataset.theme;
  await act(async()=>toggle.click());
  assert.notEqual(document.documentElement.dataset.theme,previous);
  assert.equal(fixture.saves.length,writes);
  assert.equal(globalThis.__editorCanvas.selectedId,id);
  assert.equal(document.getElementById('planting-row-count').value,'3');
  assert.equal(document.getElementById('planting-plant-spacing').value,'');
  assert.match(document.body.textContent,/Check planting area dimensions and spacing/);
});


test('Edit garden groups sharing, rename and size while More no longer contains those actions or the duplicate bed editor',async()=>{
  await openBed();await click('Back to garden');await click('More bed actions');
  const more=document.querySelector('dialog');assert.ok(more);
  assert.ok(!more.textContent.includes('Edit and plan selected bed'));
  for(const label of ['Share garden','Rename garden','Garden size'])assert.ok(![...more.querySelectorAll('button')].some(item=>item.textContent===label));
  assert.ok(!more.textContent.includes('Plant catalogue'));assert.ok(!more.textContent.includes('Mulch catalogue'));
  assert.ok(!more.textContent.includes('Your gardens'));assert.ok(more.textContent.includes('Copy bed'));
  assert.ok(!more.textContent.includes('Help')); assert.ok(!more.textContent.includes('Account'));
  await click('Close');await act(async()=>globalThis.__gardenCanvas.onSelect(null));await click('More');await click('Garden settings');
  const edit=document.querySelector('dialog');
  for(const label of ['Share garden','Rename garden','Garden size'])assert.ok([...edit.querySelectorAll('button')].some(item=>item.textContent===label));
  await click('Rename garden');await type('garden-name','Woodland garden');await click('Save name');
  assert.equal(globalThis.__editorFixture.saves.at(-1).name,'Woodland garden');
  await click('More');await click('Garden settings');await click('Garden size');await type('garden-width','600');await click('Update garden');
  assert.equal(globalThis.__editorFixture.saves.at(-1).dimensions.widthCm,600);
});

test('Recap groups plant totals by type, shows area dimensions and updates without making edits',async()=>{
  await openBed();assert.equal(button('Plan'),undefined);await click('Summary');
  assert.match(document.querySelector('aside[aria-label="Bed summary"]').textContent,/No areas yet/);
  await click('Add area');await click('Split selected area');
  await click('Summary');const writes=globalThis.__editorFixture.saves.length;
  const plants=document.querySelector('section[aria-label="Plants by type"]');
  assert.equal(plants.querySelectorAll('li').length,1);
  assert.match(plants.textContent,/Type A.*12 plants · 2 areas/);
  assert.match(document.querySelector('section[aria-label="Planting area recap"]').textContent,/100 × 100 cm/);
  const details=document.querySelector('aside[aria-label="Bed summary"]');
  assert.match(details.textContent,/Bed surface2 m²/);assert.match(details.textContent,/Outside areas0 m²/);
  assert.equal(details.querySelectorAll('input:not([type="date"])').length,0,'Recap only adds the advice date control');
  await selectArea();assert.equal(document.querySelector('section[aria-label="Area settings"] input[type="checkbox"]'), null);
  await type('planting-plant-spacing','10');await click('Summary');
  assert.match(document.querySelector('section[aria-label="Plants by type"]').textContent,/22 plants · 2 areas/);
  assert.equal(globalThis.__editorFixture.saves.length,writes+1,'switching menus does not save garden changes');
});


test('garden Recap totals plants across copied beds and shows their full footprint without creating edits',async()=>{
  const plantingPlan=planV5({areas:[areaV2({lengthCm:100,rowCount:2}),
    areaV2({id:'area-b',yCm:100,lengthCm:100,rowCount:2,plant:{...snapshot,id:'type-b',name:'Type B'}})]});
  await openBed({...bed,plantingPlan});await click('Back to garden');
  await act(async()=>window.dispatchEvent(new window.KeyboardEvent('keydown',{key:'c',ctrlKey:true,bubbles:true,cancelable:true})));
  await act(async()=>window.dispatchEvent(new window.KeyboardEvent('keydown',{key:'v',ctrlKey:true,bubbles:true,cancelable:true})));
  const fixture=globalThis.__editorFixture,writes=fixture.saves.length;
  await click('Summary');const recap=document.querySelector('aside[aria-label="Garden summary"]');
  assert.equal(document.querySelector('dialog'), null);
  assert.match(recap.textContent,/Garden summary/);assert.match(recap.textContent,/Garden surface25 m²/);assert.match(recap.textContent,/Beds2/);
  assert.match(recap.textContent,/Total plants24/);assert.match(recap.textContent,/Area occupied by beds4 m²/);
  assert.match(recap.textContent,/Area outside beds21 m²/);
  const totals=recap.querySelector('section[aria-label="Garden plants by type"]');
  assert.match(totals.textContent,/Type A12 plants/);assert.match(totals.textContent,/Type B12 plants/);
  assert.equal(recap.querySelector('input'),null);
  assert.equal(fixture.saves.length,writes,'opening Recap does not change the garden');
});

test('garden Recap shows zero plants while counting beds without planting plans',async()=>{
  await openBed();await click('Back to garden');await click('Summary');
  const recap = document.querySelector('aside[aria-label="Garden summary"]');
  assert.match(recap.textContent,/No plant rows or broadcast sowing in these beds yet/);
  assert.match(recap.textContent,/Area occupied by beds2 m²/);
  assert.equal(globalThis.__editorFixture.saves.length,0);
});


test('backdated bed edits include planting and mulch while protecting other beds and the current plan',async()=>{
  await openBed();const fixture=globalThis.__editorFixture;
  const other={...bed,id:'other-bed',name:'Other bed',xCm:150};
  fixture.historyEvents=[{id:'past-layout',gardenId:'garden-a',kind:'layout',status:'completed',eventVersion:1,order:1,date:'2025-01-01',title:'Earlier garden',notes:'',document:{name:'Garden',dimensions:{widthCm:500,lengthCm:500},beds:[bed,other]}}];
  await click('Calendar');await click('Add past bed edit');assert.ok(button('Save history record'));
  assert.equal(button('Calendar'),undefined);await click('Add area');await click('Add mulch layer');
  await click('Back to garden');
  await act(async()=>{
    globalThis.__gardenCanvas.onMoveBed(other.id,{xCm:300,yCm:0});
    globalThis.__gardenCanvas.onMoveBed(bed.id,{xCm:20,yCm:0});
  });
  assert.equal(globalThis.__gardenCanvas.beds.find(item=>item.id===other.id).xCm,150);
  await click('Save history record');await type('history-edit-date','2025-02-01');await click('Save record');
  const recorded=fixture.historyEvents.find(item=>item.kind==='bed');assert.ok(recorded);
  const saved=recorded.document.beds.find(item=>item.id===bed.id);
  assert.equal(saved.xCm,20);assert.equal(saved.areaPlan.areas.length,1);assert.equal(saved.areaPlan.areas[0].mulch.length,1);
  assert.equal(recorded.document.beds.find(item=>item.id===other.id).xCm,150);
  assert.equal(fixture.saves.length,0);
  await click('Return to current plan');await click('Calendar');assert.equal(globalThis.__editorCanvas.plan.areas.length,0);
});

test('historical metadata corrections preserve older planting geometry until planting controls are edited',async()=>{
  await openBed();const fixture=globalThis.__editorFixture;
  const old={...bed,plantingPlan:planV3({areas:[areaV2({rowCount:3})]})};
  fixture.historyEvents=[{id:'old-bed',gardenId:'garden-a',kind:'planting',bedId:bed.id,status:'completed',eventVersion:1,order:1,date:'2025-01-01',title:'Older bed',notes:'',document:{name:'Garden',dimensions:{widthCm:500,lengthCm:500},beds:[old]}}];
  await click('Calendar');await click('View completed event: Older bed');await click('Edit history record');
  assert.equal(globalThis.__editorCanvas.plan.version,5);
  await click('Settings');await type('bed-name','Earlier name');await click('Save bed');
  await click('Save history record');await click('Save record');
  assert.deepEqual(fixture.historyEvents[0].document.beds[0].plantingPlan,old.plantingPlan);
  await click('Edit history record');await selectArea();await type('planting-row-count','4');
  assert.equal(globalThis.__editorCanvas.plan.version,5);
});


test('purpose precedes planting method and green manure hides the method while keeping broadcast sowing', async () => {
  await openBed(); await click('Add area'); await click('Add mulch layer');
  const initial = globalThis.__editorCanvas.plan.areas[0];
  assert.deepEqual([...document.getElementById('area-kind').options].map((option) => option.value), ['rows', 'broadcast']);
  assert.equal(document.getElementById('area-kind').value, 'rows');
  assert.equal(document.getElementById('area-purpose').value, 'crop');
  assert.ok(document.getElementById('area-purpose').compareDocumentPosition(document.getElementById('area-kind')) & window.Node.DOCUMENT_POSITION_FOLLOWING);
  const writes = globalThis.__editorFixture.saves.length;
  await choose('area-purpose', 'green_manure');
  assert.equal(document.getElementById('area-kind'), null);
  assert.equal(globalThis.__editorCanvas.plan.areas[0].kind, 'broadcast');
  assert.equal([...document.getElementById('area-purpose').options].find((option) => option.value === 'green_manure').textContent, 'Green manure');
  assert.equal(document.body.textContent.includes('(sovescio)'), false);
  assert.equal(globalThis.__editorFixture.saves.length, writes, 'density must be supplied before saving broadcast sowing');
  await type('broadcast-density', '5');
  const broadcast = globalThis.__editorFixture.saves.at(-1).beds[0].areaPlan.areas[0];
  assert.equal(broadcast.id, initial.id); assert.equal(broadcast.widthCm, initial.widthCm); assert.deepEqual(broadcast.mulch, initial.mulch);
  assert.equal(broadcast.purpose, 'green_manure');
  await choose('area-purpose', 'crop');
  assert.equal(document.getElementById('area-kind').value, 'broadcast');
  await choose('area-kind', 'rows');
  const rows = globalThis.__editorFixture.saves.at(-1).beds[0].areaPlan.areas[0];
  assert.equal(rows.kind, 'rows'); assert.equal(rows.purpose, 'crop'); assert.equal(rows.mulch.length, 1);
});


test('areas cannot be created without a catalogue crop or seed mixture', async () => {
  await openBed();
  globalThis.__editorFixture.catalogue.plants = [];
  globalThis.__editorFixture.seedMixtures.length = 0;
  await click('Add area');
  assert.equal(globalThis.__editorCanvas.plan.areas.length, 0);
  assert.equal(globalThis.__editorFixture.saves.length, 0);
  assert.match(document.body.textContent, /Add a crop or seed mixture/);
});

test('plant selection chooses a crop first, filters optional cultivars and clears the cultivar when crops change', async () => {
  await openBed(); await click('Add area');
  const catalogue = globalThis.__editorFixture.catalogue;
  catalogue.plants.push({ ...catalogue.plants[0], id: 'type-b', name: 'Type B' });
  const cultivar = { notes: '', version: 2, plantSpacingCm: 20, rowSpacingCm: null, borderDistanceCm: null, livingMulchEnabled: null };
  catalogue.cultivars = [{ ...cultivar, id: 'var-a', plantTypeId: 'type-a', name: 'Early A' }, { ...cultivar, id: 'var-b', plantTypeId: 'type-b', name: 'Early B' }];
  await refreshAreaReferences();
  assert.deepEqual([...document.getElementById('planting-crop').options].map((option) => option.value), ['type-a', 'type-b']);
  assert.deepEqual([...document.getElementById('planting-cultivar').options].map((option) => option.value), ['', 'var-a']);
  await choose('planting-cultivar', 'var-a');
  let saved = globalThis.__editorFixture.saves.at(-1).beds[0].areaPlan.areas[0];
  assert.equal(saved.plant.id, 'type-a'); assert.equal(saved.plant.cultivarId, 'var-a'); assert.equal(saved.plantSpacingCm, 20);
  await choose('planting-crop', 'type-b');
  saved = globalThis.__editorFixture.saves.at(-1).beds[0].areaPlan.areas[0];
  assert.equal(saved.plant.id, 'type-b'); assert.equal(saved.plant.cultivarId, undefined);
  assert.deepEqual([...document.getElementById('planting-cultivar').options].map((option) => option.value), ['', 'var-b']);
  await choose('planting-cultivar', 'var-b');
  catalogue.cultivars = catalogue.cultivars.filter((item) => item.id !== 'var-b'); await refreshAreaReferences();
  assert.equal(document.getElementById('planting-cultivar').value, 'var-b');
  assert.match(document.getElementById('planting-cultivar').textContent, /Early B \(saved reference\)/);
  await choose('planting-crop', 'type-a'); await choose('area-kind', 'broadcast');
  await choose('broadcast-cultivar', 'var-a'); await type('broadcast-density', '5');
  saved = globalThis.__editorFixture.saves.at(-1).beds[0].areaPlan.areas[0];
  assert.equal(saved.sowing.kind, 'crop'); assert.equal(saved.sowing.plant.id, 'type-a'); assert.equal(saved.sowing.plant.cultivarId, 'var-a');
  await choose('broadcast-cultivar', '');
  assert.equal(globalThis.__editorFixture.saves.at(-1).beds[0].areaPlan.areas[0].sowing.plant.cultivarId, undefined);
});

test('green manure offers seed mixtures only, and does not fall back to a crop when no mixtures exist', async () => {
  await openBed(); await click('Add area'); await choose('area-purpose', 'green_manure');
  assert.equal(document.getElementById('seed-mixture').value, 'default-mix');
  for (const id of ['planting-crop', 'planting-cultivar', 'broadcast-crop', 'broadcast-cultivar', 'broadcast-material', 'area-kind']) assert.equal(document.getElementById(id), null);
  await type('broadcast-density', '10');
  assert.equal(globalThis.__editorFixture.saves.at(-1).beds[0].areaPlan.areas[0].sowing.kind, 'mixture');
  await choose('area-purpose', 'crop'); await type('broadcast-density', '10');
  globalThis.__editorFixture.seedMixtures.length = 0; await refreshAreaReferences();
  const writes = globalThis.__editorFixture.saves.length;
  await choose('area-purpose', 'green_manure'); await type('broadcast-density', '10');
  assert.equal(document.getElementById('seed-mixture').value, '');
  assert.match(document.body.textContent, /No seed mixtures are available/);
  assert.equal(globalThis.__editorFixture.saves.length, writes);
  assert.equal(document.getElementById('broadcast-crop'), null);
});


test('Harvest crop shows crop and optional cultivar only; mixtures remain exclusive to Green manure', async () => {
  await openBed(); await click('Add area');
  assert.ok(document.getElementById('planting-crop'));
  assert.equal(document.getElementById('seed-mixture'), null);
  await choose('area-kind', 'broadcast');
  assert.ok(document.getElementById('broadcast-crop'));
  assert.equal(document.getElementById('broadcast-material'), null);
  assert.equal(document.getElementById('seed-mixture'), null);
  await type('broadcast-density', '5'); await click('Add mulch layer');
  await choose('area-purpose', 'green_manure'); await type('broadcast-density', '10');
  const mixture = globalThis.__editorFixture.saves.at(-1).beds[0].areaPlan.areas[0];
  assert.equal(mixture.sowing.kind, 'mixture'); assert.ok(document.getElementById('seed-mixture'));
  const writes = globalThis.__editorFixture.saves.length;
  await choose('area-purpose', 'crop');
  assert.equal(document.getElementById('seed-mixture'), null);
  assert.equal(document.getElementById('broadcast-material'), null);
  assert.ok(document.getElementById('broadcast-crop'));
  assert.equal(document.getElementById('broadcast-density').value, '');
  assert.equal(globalThis.__editorFixture.saves.length, writes);
  await type('broadcast-density', '6');
  const crop = globalThis.__editorFixture.saves.at(-1).beds[0].areaPlan.areas[0];
  assert.equal(crop.purpose, 'crop'); assert.equal(crop.sowing.kind, 'crop');
  assert.equal(crop.id, mixture.id); assert.deepEqual(crop.mulch, mixture.mulch);
});

test('editing an older Harvest crop mixture requires choosing a crop and entering its own density', async () => {
  const legacy = { ...areaPlan(broadcast({ purpose: 'crop' })), version: 3 };
  await openBed({ ...bed, areaPlan: legacy }); await selectArea();
  assert.equal(document.getElementById('broadcast-crop').value, '');
  assert.equal(document.getElementById('seed-mixture'), null);
  assert.equal(document.getElementById('broadcast-material'), null);
  assert.equal(globalThis.__editorFixture.saves.length, 0);
  await choose('broadcast-crop', 'type-a');
  assert.equal(document.getElementById('broadcast-density').value, '');
  assert.equal(globalThis.__editorFixture.saves.length, 0);
  await type('broadcast-density', '5');
  assert.equal(globalThis.__editorFixture.saves.at(-1).beds[0].areaPlan.areas[0].sowing.kind, 'crop');
  assert.equal(legacy.areas[0].sowing.kind, 'mixture');
});


test('area names follow crop, optional cultivar and seed mixture selections without a name field', async () => {
  await openBed({ ...bed, areaPlan: areaPlan(rows({ name: 'Old custom name' })) }); await selectArea();
  const fixture = globalThis.__editorFixture, catalogue = fixture.catalogue;
  catalogue.plants.push({ ...catalogue.plants[0], id: 'type-b', name: 'Type B' });
  catalogue.cultivars = [{ id: 'var-a', plantTypeId: 'type-a', name: 'Early A', notes: '', version: 1, plantSpacingCm: null, rowSpacingCm: null, borderDistanceCm: null, livingMulchEnabled: null }];
  fixture.seedMixtures.push({ ...fixture.seedMixtures[0], id: 'second-mix', name: 'Second mixture' });
  await refreshAreaReferences(); await click('Focus area');
  assert.equal(document.getElementById('area-name'), null);
  assert.match(document.getElementById('selected-area-name').textContent, /Type A/);
  await choose('planting-cultivar', 'var-a');
  assert.match(document.getElementById('selected-area-name').textContent, /Early A/);
  await choose('planting-cultivar', '');
  assert.match(document.getElementById('selected-area-name').textContent, /Type A/);
  await choose('planting-crop', 'type-b');
  assert.match(document.getElementById('selected-area-name').textContent, /Type B/);
  await choose('area-purpose', 'green_manure'); await type('broadcast-density', '10');
  assert.match(document.getElementById('selected-area-name').textContent, /Demo mixture/);
  await choose('seed-mixture', 'second-mix');
  assert.match(document.getElementById('selected-area-name').textContent, /Second mixture/);
  assert.equal(document.getElementById('area-name'), null);
  await click('Fit bed');
  assert.match(document.getElementById('selected-area-name').textContent, /Second mixture/);
  assert.ok(!document.body.textContent.includes('Old custom name'));
  await click('Summary'); assert.match(document.body.textContent, /Second mixture/);
  await click('Back to garden'); await click('Edit bed'); await selectArea(); await click('Focus area');
  assert.match(document.getElementById('selected-area-name').textContent, /Second mixture/);
});


test('adjacent areas retain all their plants without a cross-area spacing control or override warning', async () => {
  const first = rows({ widthCm: 50, rowCount: 1, rowSpacingCm: 100, plant: { ...snapshot, rowSpacingCm: 100, borderDistanceCm: 15 } });
  const second = { ...structuredClone(first), id: 'second', xCm: 50 };
  await openBed({ ...bed, areaPlan: areaPlan(first, second) }); await selectArea();
  assert.equal(document.querySelector('section[aria-label="Area settings"] input[type="checkbox"]'), null);
  assert.ok(!document.body.textContent.includes('Keep spacing between areas'));
  await click('Summary');
  assert.match(document.querySelector('section[aria-label="Plants by type"]').textContent, /12 plants · 2 areas/);
  assert.ok(!document.body.textContent.includes('Spacing checks between different areas are overridden'));
  assert.equal(globalThis.__editorFixture.saves.length, 0);
});


test('area settings contain fields and validation without explanatory paragraphs', async () => {
  await openBed(); await click('Add area'); await click('Focus area');
  const controls = () => document.querySelector('aside[aria-label="Areas"]');
  assert.ok(document.getElementById('area-purpose'));
  assert.ok(document.getElementById('planting-crop'));
  assert.ok(document.getElementById('planting-row-count'));
  assert.equal([...controls().querySelectorAll('p')].filter(p => !p.closest('details')).length, 0);
  for (const text of ['Measurements and resizing stay', 'Saved reference:', 'Minimum clearances:', 'Grid spacing:', 'Your chosen rows', 'Custom spacing overrides']) assert.ok(!document.body.textContent.includes(text));
  const writes = globalThis.__editorFixture.saves.length;
  await type('planting-plant-spacing', '');
  assert.equal(globalThis.__editorFixture.saves.length, writes);
  assert.ok([...document.querySelectorAll('[role="alert"]')].some((element) => /spacing/.test(element.textContent)));
  await type('planting-plant-spacing', '30');
  await choose('area-purpose', 'green_manure'); await type('broadcast-density', '10.25');
  assert.ok(document.getElementById('seed-mixture'));
  assert.equal(document.getElementById('broadcast-total').readOnly, true);
  assert.equal(document.getElementById('broadcast-total').value, '21');
  assert.equal(document.getElementById('broadcast-component-0').readOnly, true);
  assert.equal(document.getElementById('broadcast-component-0').value, '21');
  assert.equal([...controls().querySelectorAll('p')].filter(p => !p.closest('details')).length, 0);
  for (const text of ['Mixture proportions are by weight', 'Green manure is grown for the soil', 'No mulch on this area']) assert.ok(!controls().textContent.includes(text));
});

function suggestionOptions() {
  const crop = (id, name) => ({ id, name, familyId: 'family-a', notes: '', version: 1, plantSpacingCm: 30, rowSpacingCm: 40, borderDistanceCm: 15 });
  return {
    location: { countryCode: 'IT', regionCode: 'IT-25', displayName: 'Lombardia' },
    catalogue: { isAdmin: false, families: [{ id: 'family-a', name: 'Family A', notes: '', version: 1, plantSpacingCm: 30, rowSpacingCm: 40 }], plants: [crop('type-a', 'Type A'), crop('type-b', 'Type B')], rules: [] },
    references: { plant_cultivars: [], plant_guidance: [], plant_depths: [], rotation_rules: [], mulch_categories: [], plant_types: [], plant_families: [], isAdmin: false,
      calendar_profiles: [{ id: 'profile', name: 'Regional', code: 'regional', version: 1 }], calendar_coverage: [{ id: 'coverage', country_code: 'IT', region_code: 'IT-25', calendar_profile_id: 'profile' }],
      plant_calendar_entries: ['type-a', 'type-b'].map((id) => ({ id, plant_type_id: id, cultivar_id: null, calendar_profile_id: 'profile', activity: 'direct_sowing', planting_method: 'seed', notes: '' })),
      calendar_windows: ['type-a', 'type-b'].map((id) => ({ id, calendar_entry_id: id, start_month: 10, end_month: 2 })) },
  };
}
const suggestionsPanel = () => document.querySelector('section[aria-label="Suggestions"]');
async function useSuggested(label) {
  const card = [...suggestionsPanel().querySelectorAll('article')].find((a) => a.querySelector('h5').textContent === label);
  assert.ok(card, `Missing suggestion ${label}`);
  await act(async () => card.querySelector('button').click());
}

test('automatic suggestions are read-only until chosen and apply atomically with geometry and mulch preserved', async () => {
  const original = rows({ mulch: [{ id: 'layer', material: straw }] });
  await openBed({ ...bed, areaPlan: areaPlan(original) }, suggestionOptions()); await click('Suggestions');
  assert.ok(suggestionsPanel()); assert.match(suggestionsPanel().textContent, /Lombardia/);
  assert.equal(globalThis.__editorFixture.saves.length, 0);
  const reads = globalThis.__editorFixture.suggestionReads;
  await useSuggested('Type B');
  const saved = globalThis.__editorFixture.saves.at(-1).beds[0].areaPlan.areas[0];
  assert.equal(saved.plant.id, 'type-b'); assert.equal(saved.id, original.id);
  for (const key of ['xCm', 'yCm', 'widthCm', 'lengthCm']) assert.equal(saved[key], original[key]);
  assert.deepEqual(saved.mulch, original.mulch);
  assert.equal(globalThis.__editorFixture.saves.length, 1);
  assert.equal(globalThis.__editorFixture.suggestionReads, reads, 'plan edits recompute locally');
  assert.equal(globalThis.__editorFixture.eventWrites, undefined);
  await click('Focus area');
  assert.ok(suggestionsPanel()); assert.equal(suggestionsPanel().querySelector('[data-draft-crop]').textContent, 'Type B');
});

test('whole-bed crop actions update the target draft area while advice keeps its recorded crop evidence', async () => {
  const first = rows({ id: 'target' });
  const neighbor = rows({ id: 'neighbor', xCm: 100 });
  const currentBed = { ...bed, widthCm: 200, areaPlan: areaPlan(first, neighbor) };
  const options = suggestionOptions();
  options.catalogue.rules = [{ id: 'recorded-neighbor', first: { kind: 'plant', id: 'type-b' },
    second: { kind: 'plant', id: 'recorded-neighbor' }, relationship: 'caution', notes: 'Recorded companion caution' }];
  const recorded = areaPlan(
    { ...first, plant: { ...first.plant, name: 'Recorded lettuce' } },
    { ...neighbor, plant: { ...neighbor.plant, id: 'recorded-neighbor', name: 'Recorded fennel' } },
  );
  await openBed(currentBed, { ...options, selectArea: false, historyEvents: [{ id: 'recorded', date: '2020-01-01', order: 1,
    status: 'completed', document: { name: 'Garden', dimensions: { widthCm: 500, lengthCm: 500 }, beds: [{ ...currentBed, areaPlan: recorded }] } }] });
  await click('Suggestions');
  const preview = [...suggestionsPanel().querySelectorAll('details')].find(item => item.querySelector('summary').textContent.startsWith('Area 1'));
  await act(async () => {
    preview.querySelector('summary').click();
    await new Promise(resolve => setTimeout(resolve, 0));
  });
  const card = () => preview.querySelector('article[aria-label="Type B"]');
  assert.match(card().textContent, /Recorded lettuce/);
  assert.match(card().textContent, /Recorded fennel/);
  const recommendation = card().textContent;
  assert.equal(card().querySelector('button').textContent, 'Use this crop');
  await act(async () => card().querySelector('button').click());
  const fixture = globalThis.__editorFixture;
  assert.equal(fixture.saves.at(-1).beds[0].areaPlan.areas[0].plant.id, 'type-b');
  assert.equal(fixture.saves.at(-1).beds[0].areaPlan.areas[1].plant.id, neighbor.plant.id);
  assert.equal(card().textContent, recommendation);
  assert.match(preview.textContent, /Last recorded crops · Recorded lettuce/);
  assert.equal(fixture.eventWrites, undefined);

  await selectArea(neighbor.id); await click('Edit area'); await choose('planting-crop', 'type-b');
  await click('Suggestions'); await choose('bed-advice-area', '');
  const reopened = [...suggestionsPanel().querySelectorAll('details')].find(item => item.querySelector('summary').textContent.startsWith('Area 1'));
  await act(async () => {
    reopened.querySelector('summary').click();
    await new Promise(resolve => setTimeout(resolve, 0));
  });
  assert.equal(reopened.querySelector('article[aria-label="Type B"]').textContent, recommendation);
});

test('Use this crop preserves a single-row pattern in a format-6 plan', async () => {
  const area = patternArea('single', { lengthCm: 100 });
  await openBed({ ...bed, areaPlan: patternPlan(area) }, suggestionOptions());
  await click('Suggestions');
  await useSuggested('Type B');
  const saved = globalThis.__editorFixture.saves.at(-1).beds[0].areaPlan;
  assert.equal(saved.version, 6);
  assert.equal(saved.areas[0].pattern.plant.id, 'type-b');
  assert.equal(saved.areas[0].rowCount, area.rowCount);
});

test('Italian care guidance groups advice for all crops in a mixed area before the crop suggestions', async () => {
  const options = suggestionOptions();
  const area = patternArea('alternating', { lengthCm: 100, rowCount: 2 });
  area.pattern.entries[0].plant = { ...snapshot, id: 'type-a', name: 'Type A' };
  area.pattern.entries[1].plant = { ...snapshot, id: 'type-b', name: 'Type B' };
  options.references.plant_guidance = [
    { id: 'care-a', plant_type_id: 'type-a', sun_requirement: 'full_sun', monthly_feed: false, watering_notes: 'Annaffiare al mattino.\nControllare il terreno.',
      seedbed_transplant_min_days: 20, seedbed_transplant_max_days: 35 },
    { id: 'care-b', plant_type_id: 'type-b', organic_feed_level: 'medium' },
  ];
  await openBed({ ...bed, areaPlan: patternPlan(area) }, { ...options, locale: 'it' });
  await click('Suggerimenti');
  const panel = document.querySelector('#bed-inspector');
  const disclosure = label => [...panel.querySelectorAll('details')].find(item => item.querySelector('summary').textContent.startsWith(label));
  const care = disclosure('Indicazioni per la cura');
  const ground = disclosure('Terreno e cronologia delle rotazioni');
  assert.match(care.querySelector('summary').textContent, /2 colture/);
  assert.equal(ground.nextElementSibling, care);
  assert.ok(care.compareDocumentPosition(panel.querySelector('article')) & window.Node.DOCUMENT_POSITION_FOLLOWING);
  const crops = [...care.querySelectorAll('details')];
  assert.deepEqual(crops.map(item => item.querySelector('summary').textContent), ['Type A', 'Type B']);
  assert.match(crops[0].textContent, /Irrigazione.*Annaffiare al mattino.*Controllare il terreno/s);
  assert.match(crops[0].textContent, /Dalla semina al trapianto20–35 giorni/);
  assert.match(crops[0].textContent, /Concimazione.*Concimazione mensileNo/s);
  assert.doesNotMatch(crops[1].textContent, /Irrigazione/);
  await choose('bed-advice-area', '');
  const bedGround = disclosure('Terreno e cronologia delle rotazioni');
  assert.equal(bedGround.nextElementSibling, disclosure('Indicazioni per la cura'));
});

test('advice date changes update seasonal results without saving or fetching and Today restores the local date', async () => {
  await openBed({ ...bed, areaPlan: areaPlan(rows()) }, suggestionOptions()); await click('Suggestions');
  const reads = globalThis.__editorFixture.suggestionReads;
  const dateId = suggestionsPanel().querySelector('input[type="date"]').id;
  await type(dateId, '2027-07-01');
  assert.match(suggestionsPanel().textContent, /Outside the recorded sowing/);
  await type(dateId, '2027-11-01'); assert.match(suggestionsPanel().textContent, /In the regional calendar window/);
  assert.equal(globalThis.__editorFixture.suggestionReads, reads); assert.equal(globalThis.__editorFixture.saves.length, 0);
  await act(async () => window.dispatchEvent(new window.Event('focus')));
  assert.equal(suggestionsPanel().querySelector('input').value, '2027-11-01', 'focus preserves explicit date');
  assert.equal(globalThis.__editorFixture.suggestionReads, reads + 1);
  await click('Today');
  const today = new Date();
  assert.equal(suggestionsPanel().querySelector('input').value, `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`);
  assert.equal(globalThis.__editorFixture.saves.length, 0);
});

test('green-manure suggestions require an explicit density before autosave', async () => {
  const original = rows({ mulch: [{ id: 'layer', material: straw }] });
  await openBed({ ...bed, areaPlan: areaPlan(original) }, suggestionOptions()); await click('Suggestions');
  await useSuggested('Demo mixture');
  assert.equal(globalThis.__editorCanvas.plan.areas[0].purpose, 'green_manure');
  assert.equal(globalThis.__editorCanvas.plan.areas[0].kind, 'broadcast');
  assert.equal(globalThis.__editorFixture.saves.length, 0);
  assert.match(document.body.textContent, /sowing density/);
  await click('Edit area'); await type('broadcast-density', '10');
  assert.equal(globalThis.__editorFixture.saves.length, 1);
  const saved = globalThis.__editorFixture.saves[0].beds[0].areaPlan.areas[0];
  assert.equal(saved.sowing.mixture.id, 'default-mix'); assert.equal(saved.density, 10);
  assert.deepEqual(saved.mulch, original.mulch); assert.equal(saved.id, original.id);
});

test('suggestion failures retry independently without blocking editing or claiming safe rotation', async () => {
  await openBed({ ...bed, areaPlan: areaPlan(rows()) }, { ...suggestionOptions(),
    referenceLoad: async () => { throw Error('Reference offline'); }, suggestionHistoryLoad: async () => { throw Error('History offline'); } });
  await click('Suggestions');
  assert.match(suggestionsPanel().textContent, /Reference guidance could not be loaded/);
  assert.match(suggestionsPanel().textContent, /Rotation advice is unavailable/);
  assert.ok(!suggestionsPanel().textContent.includes('Some of this ground has no recorded'));
  await click('Edit area'); await type('planting-row-count', '3'); await click('Suggestions'); assert.equal(globalThis.__editorFixture.saves.length, 1);
  delete globalThis.__editorFixture.referenceLoad; delete globalThis.__editorFixture.suggestionHistoryLoad;
  await click('Retry suggestions');
  assert.ok(!suggestionsPanel().textContent.includes('could not be loaded'));
  assert.match(suggestionsPanel().textContent, /Some of this ground has no recorded/);
  assert.equal(globalThis.__editorFixture.saves.length, 1);
});

test('returning from history refreshes suggestions, including corrected and deleted observations', async () => {
  await openBed({ ...bed, areaPlan: areaPlan(rows()) }, suggestionOptions()); await click('Suggestions');
  const fixture = globalThis.__editorFixture;
  fixture.historyEvents = [{ id: 'past', date: '2020-01-01', order: 1, title: 'Recorded crop', notes: '', status: 'completed', kind: 'layout',
    document: { name: 'Garden', dimensions: { widthCm: 500, lengthCm: 500 }, beds: [{ ...bed, areaPlan: areaPlan(rows({ plant: { ...snapshot, name: 'Old crop' } })) }] } }];
  await click('Calendar'); await click('Calendar');
  assert.match(suggestionsPanel().textContent, /Old cropRecorded Jan 1, 2020.*100% of the ground/s);
  fixture.historyEvents[0].document.beds[0].areaPlan.areas[0].plant.name = 'Corrected crop';
  await act(async () => window.dispatchEvent(new window.Event('focus')));
  assert.match(suggestionsPanel().textContent, /Corrected cropRecorded/);
  fixture.historyEvents = [];
  await act(async () => window.dispatchEvent(new window.Event('focus')));
  assert.ok(!suggestionsPanel().textContent.includes('Corrected cropRecorded'));
  assert.equal(fixture.saves.length, 0);
});

test('late suggestion responses after leaving the editor cannot replace the next garden state', async () => {
  let finish;
  await openBed({ ...bed, areaPlan: areaPlan(rows()) }, { ...suggestionOptions(), suggestionHistoryLoad: () => new Promise((resolve) => { finish = resolve; }) });
  await click('Back to garden');
  await act(async () => finish([]));
  assert.equal(suggestionsPanel(), null); assert.equal(globalThis.__editorFixture.saves.length, 0);
});

test('automatic advice date advances at midnight while an explicit planning date stays fixed', async () => {
  const NativeDate = globalThis.Date, nativeTimeout = globalThis.setTimeout;
  let now = new NativeDate(2026, 10, 18, 23, 59, 59).getTime();
  const scheduled = [];
  globalThis.Date = class extends NativeDate {
    constructor(...args) { super(...(args.length ? args : [now])); }
    static now() { return now; }
  };
  globalThis.setTimeout = (callback, delay, ...args) => {
    const timer = nativeTimeout(callback, delay, ...args);
    if (delay >= 1000) scheduled.push({ callback, timer });
    return timer;
  };
  try {
    await openBed({ ...bed, areaPlan: areaPlan(rows()) }, suggestionOptions()); await click('Suggestions');
    assert.equal(suggestionsPanel().querySelector('input').value, '2026-11-18');
    now = new NativeDate(2026, 10, 19, 0, 0, 0).getTime();
    const midnight = scheduled.at(-1); clearTimeout(midnight.timer);
    await act(async () => midnight.callback());
    assert.equal(suggestionsPanel().querySelector('input').value, '2026-11-19');
    await type(suggestionsPanel().querySelector('input').id, '2027-04-01');
    now = new NativeDate(2026, 10, 20, 0, 0, 0).getTime();
    const nextMidnight = scheduled.at(-1); clearTimeout(nextMidnight.timer);
    await act(async () => nextMidnight.callback());
    assert.equal(suggestionsPanel().querySelector('input').value, '2027-04-01');
    assert.equal(globalThis.__editorFixture.saves.length, 0);
  } finally {
    globalThis.Date = NativeDate; globalThis.setTimeout = nativeTimeout;
    for (const { timer } of scheduled) clearTimeout(timer);
  }
});

test('area deletion and confirmed clearing can restore complete planting and mulch snapshots', async () => {
  const groundWork = [{ id: 'bed-work', title: 'Prepare soil', notes: '', type: 'prepare_ground' }];
  const area = rows({ mulch: [{ id: 'mulch-layer', material: straw }] });
  const otherBed = { ...bed, id: 'other-bed', xCm: 200, areaPlan: areaPlan(rows({ id: 'other-area' })) };
  await openBed({ ...bed, areaPlan: { ...areaPlan(area), groundWork } }, { otherBeds: [otherBed] });
  const original = structuredClone(globalThis.__editorCanvas.plan);
  await click('Remove selected area');
  assert.equal(globalThis.__editorFixture.saves.at(-1).beds[0].areaPlan.areas.length, 0);
  await click('Undo');
  assert.deepEqual(globalThis.__editorCanvas.plan, original);
  assert.deepEqual(globalThis.__editorFixture.saves.at(-1).beds[0].areaPlan, original);
  assert.equal(globalThis.__editorCanvas.selectedId, null);
  await selectArea();
  assert.equal(button('Delete all areas'), undefined);
  const sections = [...document.querySelectorAll('#bed-inspector details')];
  assert.ok(sections.every((section) => section.querySelector('summary').textContent !== 'Plan tools'));
  assert.equal(sections.find((section) => section.querySelector('summary').textContent === 'Area actions').open, true);
  await act(async () => globalThis.__editorCanvas.onSelect(null));
  assert.ok(document.querySelector('#bed-inspector').contains(button('Delete all areas')));
  const count = globalThis.__editorFixture.saves.length;
  await click('Delete all areas');
  assert.equal(globalThis.__editorFixture.saves.length, count, 'opening confirmation does not clear');
  await click('Keep areas');
  assert.deepEqual(globalThis.__editorCanvas.plan, original);
  await click('Delete all areas'); await confirmDeleteAllAreas();
  assert.equal(button('Delete all areas'), undefined);
  assert.equal(globalThis.__editorCanvas.plan.areas.length, 0);
  assert.deepEqual(globalThis.__editorFixture.saves.at(-1).beds[0].areaPlan.groundWork, groundWork);
  assert.deepEqual(globalThis.__editorFixture.saves.at(-1).beds[1].areaPlan, otherBed.areaPlan);
  await click('Undo'); assert.deepEqual(globalThis.__editorCanvas.plan, original);
});

test('phone Recap exposes bulk deletion and returns to Recap after cancelling', async () => {
  const media = window.matchMedia;
  window.matchMedia = (query) => ({ matches: query.startsWith('(max-width: 639px)'), addEventListener() {}, removeEventListener() {} });
  try {
    await openBed({ ...bed, areaPlan: areaPlan(rows()) }, { selectArea: false });
    assert.equal(Boolean(button('Delete all areas')), false);
    await click('Summary');
    assert.ok(document.querySelector('dialog[open] aside').contains(button('Delete all areas')));
    await click('Delete all areas');
    await click('Keep areas');
    assert.ok(document.querySelector('dialog[open] aside').contains(button('Delete all areas')));
    assert.equal(globalThis.__editorFixture.saves.length, 0);
    await click('Delete all areas'); await confirmDeleteAllAreas();
    assert.equal(Boolean(button('Delete all areas')), false);
    assert.equal(globalThis.__editorFixture.saves.at(-1).beds[0].areaPlan.areas.length, 0);
  } finally {
    window.matchMedia = media;
  }
});

test('Bed Settings can clear an overlapping legacy layout that the area editor cannot load', async () => {
  const legacy = { ...bed, plantingPlan: plan(), mulchPlan: mulchPlan({ areas: [mulchArea({ widthCm: 50 })] }) };
  await openBed(legacy);
  assert.match(document.body.textContent, /older layout has independent overlapping mulch/);
  assert.equal(Boolean(button('Delete all areas')), false);
  await click('Settings');
  await act(async () => document.querySelector('#bed-inspector summary').click());
  await click('Delete all areas');
  assert.match(document.querySelector('dialog[open]').textContent, /clears the saved layout/);
  await confirmDeleteAllAreas();
  assert.equal(Boolean(button('Delete all areas')), false);
  assert.equal(globalThis.__editorFixture.saves.at(-1).beds[0].areaPlan.areas.length, 0);
});

test('area search selects cultivars directly in rows, broadcast crops and a mixed-row component', async () => {
  const cropA = { ...snapshot, version: 1, notes: '', familyId: 'family-a' };
  const cropB = { ...cropA, id: 'type-b', name: 'Chard', familyId: 'family-b' };
  const cultivar = { id: 'var-b', plantTypeId: cropB.id, name: 'Émeraude', version: 1, notes: '', plantSpacingCm: 20,
    rowSpacingCm: null, borderDistanceCm: null, livingMulchEnabled: null };
  const catalogue = { plants: [cropA, cropB], cultivars: [cultivar], rules: [], isAdmin: false,
    families: [{ id: 'family-a', name: 'Family A' }, { id: 'family-b', name: 'Family B' }] };
  await openBed({ ...bed, areaPlan: patternPlan(patternArea('single')) }, { catalogue });
  const count = globalThis.__editorFixture.saves.length;
  await choose('planting-family', 'family-a');
  await type('planting-search', 'EMERAUDE');
  assert.match(document.body.textContent, /No matching entries/);
  assert.equal(button('Émeraude · Chard'), undefined);
  await choose('planting-family', '');
  assert.equal(globalThis.__editorFixture.saves.length, count);
  await click('Émeraude · Chard');
  assert.equal(document.getElementById('planting-search').value, '');
  assert.equal(document.getElementById('planting-crop').value, cropB.id);
  assert.equal(document.getElementById('planting-cultivar').value, cultivar.id);
  await choose('area-kind', 'broadcast'); await type('broadcast-density', '5');
  await type('broadcast-search', cropA.name); await click(cropA.name);
  await type('broadcast-search', 'emeraude'); await click('Émeraude · Chard');
  assert.equal(globalThis.__editorCanvas.plan.areas[0].sowing.plant.cultivarId, cultivar.id);
  await choose('area-kind', 'rows'); await choose('row-pattern', 'alternating');
  const component = globalThis.__editorCanvas.plan.areas[0].pattern.entries[1];
  await type(`pattern-${component.id}-search`, 'emeraude'); await click('Émeraude · Chard');
  assert.equal(globalThis.__editorCanvas.plan.areas[0].pattern.entries[1].plant.cultivarId, cultivar.id);
});

test('undoing a zoomed area keeps the bed page usable', async () => {
  await openBed(); await click('Add area'); await click('Focus area');
  assert.ok(button('Fit bed'));
  await click('Undo');
  assert.ok(button('Back to garden'));
  assert.equal(globalThis.__editorCanvas.plan.areas.length, 0);
  assert.equal(button('Undo').disabled, true);
});

test('a bed opens without a selected area and clicking an area replaces the active controls', async () => {
  await openBed({ ...bed, plantingPlan: planV5() }, { selectArea: false });
  assert.equal(button('Areas'), undefined);
  assert.equal(button('Edit selected area'), undefined);
  assert.equal(document.getElementById('planting-row-count'), null);
  assert.equal(globalThis.__editorCanvas.selectedId, null);
  assert.equal(button('Resize area').disabled, true);
  assert.equal(button('Focus area').disabled, true);
  const areaId = globalThis.__editorCanvas.plan.areas[0].id;
  await click('Settings');
  await act(async () => globalThis.__editorCanvas.onSelect(areaId, false));
  assert.ok(document.getElementById('bed-name'));
  assert.equal(document.getElementById('planting-row-count'), null, 'drag selection does not open controls');
  await selectArea();
  assert.ok(document.getElementById('planting-row-count'));
  assert.equal(document.getElementById('bed-name'), null);
  await click('Summary');
  assert.equal(document.getElementById('planting-row-count'), null);
  await selectArea(areaId);
  const inspector = document.getElementById('bed-inspector');
  const canvas = document.querySelector('[data-testid="bed-canvas"]');
  assert.ok(inspector.contains(document.getElementById('planting-row-count')));
  assert.ok(inspector.classList.contains('flex'));
  assert.ok(inspector.classList.contains('lg:border-l'));
  assert.ok(canvas.compareDocumentPosition(inspector) & window.Node.DOCUMENT_POSITION_FOLLOWING);
  await click('Hide controls');
  assert.ok(document.getElementById('bed-inspector').classList.contains('hidden'));
  assert.equal(document.activeElement.id, 'bed-area-canvas');
  await selectArea();
  assert.ok(document.getElementById('bed-inspector').classList.contains('flex'));
  await act(async () => globalThis.__editorCanvas.onSelect(null));
  assert.equal(document.getElementById('planting-row-count'), null);
  await selectArea(areaId);
  await click('Back to garden'); await click('Edit bed');
  assert.equal(globalThis.__editorCanvas.selectedId, null);
});

test('numeric geometry rejects overflow and off-grid input and saves valid positions through the usual queue', async () => {
  await openBed(); await click('Settings');
  await type('bed-position-xCm', '450'); await click('Update position');
  assert.match(document.body.textContent, /extend outside the garden/);
  assert.equal(globalThis.__editorFixture.saves.length, 0);
  await type('bed-position-xCm', '101'); await click('Update position');
  assert.match(document.body.textContent, /multiples of 5 cm/);
  await type('bed-position-xCm', '100'); await click('Update position');
  assert.equal(globalThis.__editorFixture.saves.at(-1).beds[0].xCm, 100);
  await click('Back to garden'); await click('Undo');
  assert.equal(globalThis.__gardenCanvas.beds[0].xCm, 0);
  await click('Select fixture bed'); await click('Edit bed'); await click('Add area');
  await type('area-bounds-xCm', '25'); await click('Update area bounds');
  assert.match(document.body.textContent, /extend outside the bed/);
  assert.equal(globalThis.__editorCanvas.plan.areas[0].xCm, 0);
  await type('area-bounds-xCm', '0'); await type('area-bounds-lengthCm', '150'); await click('Update area bounds');
  assert.equal(globalThis.__editorFixture.saves.at(-1).beds[0].areaPlan.areas[0].lengthCm, 150);
  await click('Undo'); assert.equal(globalThis.__editorCanvas.plan.areas[0].lengthCm, 200);
});

test('garden deletion undo preserves a complete bed and queues restoration behind a pending delete save', async () => {
  await openBed({ ...bed, plantingPlan: planV5(), mulchPlan: mulchPlan() }); await click('Back to garden');
  const original = structuredClone(globalThis.__gardenCanvas.beds[0]);
  let release;
  globalThis.__editorFixture.save = () => new Promise(resolve => { release = resolve; });
  await act(async () => window.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Delete', bubbles: true, cancelable: true })));
  assert.equal(globalThis.__gardenCanvas.beds.length, 0);
  await click('Undo');
  assert.deepEqual(globalThis.__gardenCanvas.beds[0], original);
  globalThis.__editorFixture.save = async () => {};
  await act(async () => release());
  assert.deepEqual(globalThis.__editorFixture.saves.at(-1).beds[0], original);
  assert.equal(button('Undo').disabled, true, 'undo stays in the header without changing layout when exhausted');
});


test('selecting a garden bed swaps the sidebar tools and keeps inspection in the footer', async () => {
  await openBed(); await click('Back to garden');
  await act(async()=>globalThis.__gardenCanvas.onSelect(null));
  const footer=document.querySelector('footer'); const canvasButton=button('Select fixture bed');
  const rail = button('Add bed').parentElement.parentElement;
  assert.deepEqual([...rail.querySelectorAll('button')].map(item=>item.getAttribute('aria-label')),['Add bed','Paste bed']);
  assert.deepEqual([...footer.querySelectorAll('button')].map(item=>item.textContent),['Summary','Calendar','More']);
  const row=footer.firstElementChild;
  assert.equal(button('Resize bed'), undefined);
  await click('Select fixture bed');
  assert.equal(document.querySelector('footer'),footer); assert.equal(footer.firstElementChild,row);
  assert.equal(row.children.length,1); assert.equal(document.querySelector('dialog'),null);
  assert.equal(button('Resize bed').disabled, false);
  assert.deepEqual([...rail.querySelectorAll('button')].map(item=>item.getAttribute('aria-label')),['Edit bed','Resize bed','More bed actions']);
  assert.deepEqual([...footer.querySelectorAll('button')].map(item=>item.textContent),['Bed summary','Calendar']);
  assert.equal(button('Select fixture bed'),canvasButton); assert.equal(document.querySelector('[data-testid="bed-canvas"]'),null);
  await act(async()=>globalThis.__gardenCanvas.onSelect(null));
  assert.equal(footer.firstElementChild,row); assert.ok(button('Summary'));
});

test('explicit area resize survives adjustments and ends on Done, deselection, undo and redo', async () => {
  await openBed({ ...bed, areaPlan: areaPlan(rows({ id: 'resize-area' })) });
  assert.equal(globalThis.__editorCanvas.resizing, false);
  await click('Resize area'); assert.equal(globalThis.__editorCanvas.resizing, true);
  const area = globalThis.__editorCanvas.plan.areas[0];
  await act(async () => globalThis.__editorCanvas.onBounds(area.id, { ...area, widthCm: area.widthCm - 5 }));
  assert.equal(globalThis.__editorCanvas.resizing, true);
  assert.equal(globalThis.__editorCanvas.plan.areas[0].widthCm, area.widthCm - 5);
  await click('Done resizing'); assert.equal(globalThis.__editorCanvas.resizing, false);
  await click('Resize area'); await act(async () => globalThis.__editorCanvas.onSelect(null));
  assert.equal(globalThis.__editorCanvas.resizing, false);
  await click('Undo'); assert.equal(globalThis.__editorCanvas.resizing, false);
  assert.equal(button('Redo').disabled, false);
  await click('Redo'); assert.equal(globalThis.__editorCanvas.resizing, false);
  await act(async () => globalThis.__editorCanvas.onSelect('resize-area'));
  await click('Pan view'); assert.equal(globalThis.__editorCanvas.panning, true);
  await click('Resize area');
  assert.equal(globalThis.__editorCanvas.panning, false); assert.equal(globalThis.__editorCanvas.resizing, true);
  await click('Pan view'); assert.equal(globalThis.__editorCanvas.resizing, false);
  await click('Pan view'); await selectArea(); assert.equal(globalThis.__editorCanvas.panning, false);
});

test('creating an area starts resizing; focused editor shares mode and visible redo', async () => {
  await openBed(); await click('Add area');
  assert.equal(globalThis.__editorCanvas.resizing, true);
  const id = globalThis.__editorCanvas.selectedId;
  await act(async () => globalThis.__editorCanvas.onOpenArea({ kind: 'planting', id }));
  assert.equal(globalThis.__editorCanvas.resizing, true);
  await click('Done resizing'); assert.equal(globalThis.__editorCanvas.resizing, false);
  assert.ok(button('Redo')); assert.equal(button('Redo').disabled, true);
  await click('Undo'); assert.ok(button('Back to garden'));
  await click('Redo'); assert.equal(globalThis.__editorCanvas.resizing, false);
});

test('bed selection needs explicit Resize and a newly created bed starts resizing', async () => {
  await openBed(); await click('Back to garden');
  assert.equal(globalThis.__gardenCanvas.resizing, false);
  await click('Resize bed');
  assert.equal(globalThis.__gardenCanvas.resizing, true);
  await click('Done resizing'); assert.equal(globalThis.__gardenCanvas.resizing, false);
  await click('Add bed'); await type('bed-name', 'New bed'); await type('bed-width', '50'); await type('bed-length', '50');
  const submit = document.querySelector('#garden-add-bed button[type="submit"]'); assert.ok(submit);
  assert.ok(submit.closest('aside').classList.contains('lg:border-l'));
  assert.equal(document.querySelector('dialog'), null);
  await act(async () => submit.click());
  assert.equal(globalThis.__gardenCanvas.resizing, true);
  assert.equal(globalThis.__gardenCanvas.beds.find(item => item.id === globalThis.__gardenCanvas.selectedId).name, 'New bed');
  await click('Undo'); assert.equal(globalThis.__gardenCanvas.resizing, false);
  assert.equal(globalThis.__gardenCanvas.beds.length, 1);
  await click('Redo'); assert.equal(globalThis.__gardenCanvas.resizing, false);
  assert.equal(globalThis.__gardenCanvas.beds.length, 2);
});

test('family filtering narrows crop choices without editing planting and works in focused row and broadcast editors', async () => {
  await openBed(); await click('Add area');
  const catalogue = globalThis.__editorFixture.catalogue;
  catalogue.families.push({ ...catalogue.families[0], id: 'family-b', name: 'Family B' }, { ...catalogue.families[0], id: 'family-empty', name: 'Empty family' });
  catalogue.plants.push({ ...catalogue.plants[0], id: 'type-b', name: 'Type B', familyId: 'family-b' });
  catalogue.cultivars = [{ id: 'var-b', plantTypeId: 'type-b', name: 'Early B', version: 1, notes: '', plantSpacingCm: 20, rowSpacingCm: null, borderDistanceCm: null, livingMulchEnabled: null }];
  await refreshAreaReferences();
  const count = globalThis.__editorFixture.saves.length;
  await choose('planting-family', 'family-b');
  assert.deepEqual([...document.getElementById('planting-crop').options].map(option => option.value), ['', 'type-b']);
  assert.match(document.body.textContent, /Current planting: Type A/);
  assert.equal(globalThis.__editorFixture.saves.length, count);
  await choose('planting-crop', 'type-b'); await choose('planting-cultivar', 'var-b');
  let area = globalThis.__editorCanvas.plan.areas[0];
  assert.equal(area.plant.id, 'type-b'); assert.equal(area.plant.cultivarId, 'var-b');
  assert.equal(area.plantSpacingCm, 20);
  const savedCount = globalThis.__editorFixture.saves.length;
  await choose('planting-family', 'family-empty'); assert.match(document.body.textContent, /No crops in this family/);
  assert.equal(document.getElementById('planting-cultivar'), null);
  assert.equal(globalThis.__editorFixture.saves.length, savedCount);
  await choose('planting-family', ''); assert.equal(document.getElementById('planting-crop').value, 'type-b');
  await click('Focus area'); await choose('planting-family', 'family-a');
  assert.deepEqual([...document.getElementById('planting-crop').options].map(option => option.value), ['', 'type-a']);
  await choose('planting-crop', 'type-a');
  assert.equal(globalThis.__editorCanvas.plan.areas[0].plant.cultivarId, undefined);
  await choose('area-kind', 'broadcast'); await choose('broadcast-family', 'family-b');
  assert.deepEqual([...document.getElementById('broadcast-crop').options].map(option => option.value), ['', 'type-b']);
  await choose('broadcast-crop', 'type-b'); await choose('broadcast-cultivar', 'var-b'); await type('broadcast-density', '5');
  area = globalThis.__editorCanvas.plan.areas[0];
  assert.equal(area.sowing.plant.id, 'type-b'); assert.equal(area.sowing.plant.cultivarId, 'var-b');
});

test('family filtering retains saved references and safely resets when the selected family disappears', async () => {
  await openBed(); await click('Add area');
  const catalogue = globalThis.__editorFixture.catalogue;
  catalogue.plants = []; await refreshAreaReferences();
  assert.match(document.getElementById('planting-crop').textContent, /Type A \(saved reference\)/);
  const count = globalThis.__editorFixture.saves.length;
  await choose('planting-family', 'family-a'); assert.match(document.body.textContent, /Current planting: Type A/);
  catalogue.families = []; await refreshAreaReferences();
  assert.equal(document.getElementById('planting-family').value, '');
  assert.equal(document.getElementById('planting-crop').value, 'type-a');
  assert.equal(globalThis.__editorFixture.saves.length, count);
});

test('removing a seed mixture keeps its saved plan reference visible without editing the bed', async () => {
  await openBed(); await click('Add area'); await choose('area-purpose', 'green_manure'); await type('broadcast-density', '5');
  const before = structuredClone(globalThis.__editorCanvas.plan), count = globalThis.__editorFixture.saves.length;
  globalThis.__editorFixture.seedMixtures = []; await refreshAreaReferences();
  assert.equal(document.getElementById('seed-mixture').value, 'default-mix');
  assert.match(document.getElementById('seed-mixture').textContent, /Demo mixture \(saved reference\)/);
  assert.doesNotMatch(document.body.textContent, /No seed mixtures are available/);
  assert.deepEqual(globalThis.__editorCanvas.plan, before); assert.equal(globalThis.__editorFixture.saves.length, count);
});

test('advice is separate from editable settings and retains the planning date across panels and selections', async () => {
  const first = rows({ id: 'first', widthCm: 50 }), second = rows({ id: 'second', xCm: 50, widthCm: 50 });
  await openBed({ ...bed, areaPlan: areaPlan(first, second) }, suggestionOptions()); await selectArea();
  assert.ok(document.getElementById('planting-crop')); assert.equal(suggestionsPanel(), null);
  const canvas = document.querySelector('[data-testid="bed-canvas"]'), resize = button('Resize area'), focus = button('Focus area');
  await click('Suggestions');
  assert.ok(suggestionsPanel()); assert.equal(document.getElementById('planting-crop'), null);
  await type(suggestionsPanel().querySelector('input[type="date"]').id, '2027-04-01');
  await selectArea(second.id);
  assert.ok(button('Edit area').classList.contains('w-auto'));
  assert.equal(suggestionsPanel().querySelector('input').value, '2027-04-01');
  assert.equal(document.getElementById('bed-advice-area').value, second.id);
  assert.equal(document.getElementById('planting-crop'), null);
  await act(async () => globalThis.__editorCanvas.onSelect(null));
  assert.equal(document.getElementById('bed-advice-area').value, '');
  assert.equal(suggestionsPanel().querySelector('input').value, '2027-04-01');
  const firstPreview = [...suggestionsPanel().querySelectorAll('details')].find(item => item.querySelector('summary').textContent.startsWith('Area 1'));
  assert.equal(firstPreview.open, false);
  assert.equal(firstPreview.querySelector('article'), null);
  await act(async () => {
    firstPreview.querySelector('summary').click();
    await new Promise(resolve => setTimeout(resolve, 0));
  });
  assert.equal(firstPreview.open, true);
  assert.ok(firstPreview.querySelector('article'));
  assert.equal(button('Resize area'), resize); assert.equal(resize.disabled, true);
  assert.equal(button('Focus area'), focus); assert.equal(focus.disabled, true);
  await act(async () => globalThis.__editorCanvas.onSelect(first.id));
  assert.equal(resize.disabled, false); assert.equal(focus.disabled, false);
  await click('Summary'); assert.equal(suggestionsPanel(), null);
  await click('Settings'); assert.equal(suggestionsPanel(), null);
  await click('Suggestions'); assert.equal(suggestionsPanel().querySelector('input').value, '2027-04-01');
  assert.equal(document.querySelector('[data-testid="bed-canvas"]'), canvas);
  assert.equal(globalThis.__editorFixture.saves.length, 0);
});

test('garden saves stay quiet and errors clear after a successful retry', async () => {
  await openBed(); await click('Back to garden');
  const selector = document.querySelector('button[title="Choose garden"]');
  const status = () => [...document.querySelectorAll('[role="status"]')].find(item => item.textContent === 'Saving…');
  assert.equal(status(), undefined); assert.ok(!document.body.textContent.includes('Saved'));
  let finish;
  globalThis.__editorFixture.save = () => new Promise(resolve => { finish = resolve; });
  await act(async () => globalThis.__gardenCanvas.onMoveBed(bed.id, { xCm: 50, yCm: 0 }));
  assert.equal(status(), undefined);
  assert.ok(!selector.textContent.includes('Saving')); assert.equal(document.querySelector('button[title="Choose garden"]'), selector);
  await act(async () => finish()); assert.equal(status(), undefined);
  assert.ok(!document.body.textContent.includes('Saved'));
  globalThis.__editorFixture.save = async () => { throw Error('Offline fixture'); };
  await act(async () => globalThis.__gardenCanvas.onMoveBed(bed.id, { xCm: 75, yCm: 0 }));
  const error = document.querySelector('[role="alert"]');
  assert.match(error.textContent, /current changes are not saved/); assert.equal(error.closest('header'), null);
  assert.ok(!selector.textContent.includes('not saved')); assert.equal(status(), undefined);
  globalThis.__editorFixture.save = async () => {};
  await click('Retry save'); assert.equal(document.querySelector('[role="alert"]'), null);
  assert.equal(status(), undefined); assert.ok(!document.body.textContent.includes('Saved'));
  assert.equal(globalThis.__editorFixture.saves.at(-1).beds[0].xCm, 75);
});


test('garden resizing updates all areas atomically, preserves minimum rows and restores complete snapshots with Undo/Redo', async () => {
  const original = { ...bed, areaPlan: areaPlan(rows({ widthCm: 50, mulch: [{ id: 'layer', material: straw }] }), rows({ id: 'second', xCm: 50, widthCm: 50 })) };
  await openBed(original); await click('Back to garden');
  await act(async () => globalThis.__gardenCanvas.onResizeBed(bed.id, { ...bed, widthCm: 80, lengthCm: 100 }));
  const resized = structuredClone(globalThis.__editorFixture.saves.at(-1).beds[0]);
  assert.equal(globalThis.__editorFixture.saves.length, 1); assert.deepEqual(resized.areaPlan.areas.map(a => [a.xCm, a.widthCm, a.lengthCm, a.rowCount]), [[0,40,100,2],[40,40,100,2]]);
  assert.deepEqual(resized.areaPlan.areas[0].mulch, original.areaPlan.areas[0].mulch);
  await click('Undo'); assert.deepEqual(globalThis.__gardenCanvas.beds[0], original);
  await click('Redo'); assert.deepEqual(globalThis.__gardenCanvas.beds[0], resized);
  const writes = globalThis.__editorFixture.saves.length;
  await act(async () => globalThis.__gardenCanvas.onResizeBed(bed.id, { ...bed, widthCm: 60, lengthCm: 100 }));
  assert.equal(globalThis.__editorFixture.saves.length, writes); assert.deepEqual(globalThis.__gardenCanvas.beds[0], resized);
  assert.equal(globalThis.__editorFixture.historyEvents?.length ?? 0, 0);
});

test('garden and bed actions stay separate and general Help/Account live in the top-right Menu', async () => {
  await openBed(); await click('Back to garden');
  await act(async () => globalThis.__gardenCanvas.onSelect(null));
  const toolbar = () => [...document.querySelectorAll('footer button')].map(b => b.textContent);
  assert.deepEqual(toolbar(), ['Summary','Calendar','More']);
  await click('More'); let dialog = document.querySelector('dialog');
  assert.ok(button('Garden settings')); assert.ok(button('Paste bed')); assert.equal(dialog.contains(button('Paste bed')), false);
  assert.equal(button('Copy bed'), undefined);
  assert.ok(!dialog.textContent.includes('Help')); assert.ok(!dialog.textContent.includes('Account')); await click('Close');
  await click('Select fixture bed'); assert.deepEqual(toolbar(), ['Bed summary','Calendar']);
  await click('More bed actions'); dialog = document.querySelector('dialog');
  assert.ok(button('Copy bed')); assert.ok(button('Delete bed')); assert.equal(button('Garden settings'), undefined); assert.equal(button('Paste bed'), undefined);
  await click('Close'); await click('App menu'); assert.ok(button('Help')); assert.ok(button('Account')); assert.equal(button('Copy bed'), undefined);
  assert.equal(document.querySelectorAll('dialog button[aria-label^="Switch to"]').length, 0);
  assert.ok(document.querySelector('header[data-page-header] button[aria-label^="Switch to"]'));
  const menu = button('App menu');
  await click('Help');
  assert.equal(document.querySelector('dialog'), null);
  assert.equal(document.activeElement, document.querySelector('[data-workspace-screen="help"] h1'));
  assert.equal(document.activeElement.textContent, 'How to use Myco');
  assert.ok(menu.closest('[inert]'));
  await act(async () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true, cancelable: true })));
  assert.equal(globalThis.__gardenCanvas.beds.length, 1);
  await click('Back to previous screen');
  assert.equal(document.activeElement, menu);
  assert.equal(menu.closest('[inert]'), null);
  await click('More bed actions'); await click('Copy bed');
  await act(async () => globalThis.__gardenCanvas.onSelect(null));
  await click('Paste bed');
  assert.equal(globalThis.__gardenCanvas.beds.length, 2);
  assert.match(document.querySelector('[role="status"]').textContent, /Added/);
});

test('global Account checks protect an invalid bed draft and wait for the garden save queue', async () => {
  await openBed(); await act(async () => root.unmount());
  function Probe() { globalThis.__signOutCheck = useWorkspaceNavigation().beforeSignOut; return null; }
  root = createRoot(document.getElementById('root'));
  const garden = { id:'garden-a',ownerId:'owner-a',name:'Garden',dimensions:{widthCm:500,lengthCm:500},beds:[bed],version:1,updatedAt:'2026-01-01' };
  await act(async () => root.render(createElement(WorkspaceNavigation, { destination:'gardens', user:{id:'owner-a'}, onNavigate() {} },
    createElement(Probe), createElement(GardenPage, { user:{id:'owner-a'}, garden, onSaved() {}, onChooseGardens() {}, pickerOpen:false, onReload:async()=>{}, onDiscardChanges() {} }))));
  await click('Select fixture bed'); await click('Edit bed'); await click('Add area'); await type('planting-plant-spacing','');
  assert.match(await globalThis.__signOutCheck(), /Complete or discard/);
  await type('planting-plant-spacing','30'); await click('Back to garden');
  let finish; globalThis.__editorFixture.save=()=>new Promise(resolve=>{finish=resolve;});
  await act(async()=>globalThis.__gardenCanvas.onMoveBed(bed.id,{xCm:50,yCm:0}));
  let finished=false; const checking=globalThis.__signOutCheck().then(value=>{finished=true;return value;});
  await Promise.resolve(); assert.equal(finished,false);
  await act(async()=>finish()); assert.equal(await checking,null);
});

test('bed More uses the name and dimensions only in its dialog title', async () => {
  await openBed();await click('Back to garden');await click('More bed actions');
  const dialog=document.querySelector('dialog');
  assert.equal(dialog.querySelector('h2').textContent,`${bed.name} · ${bed.widthCm} × ${bed.lengthCm} cm`);
  assert.equal(dialog.textContent.split(bed.name).length-1,1);
});

test('editor Calendar opens beside selected beds and full calendar waits for pending saves', async () => {
  let opened=0,finish;
  await openBed(bed,{onOpenCalendar:()=>opened++});await click('Back to garden');
  assert.ok(button('Calendar'));await click('More bed actions');assert.equal(document.querySelector('dialog').textContent.includes('Calendar'),false);await click('Close');
  await click('Calendar');assert.ok(document.querySelector('[aria-label="Editor calendar"]'));await click('Close calendar');
  globalThis.__editorFixture.save=()=>new Promise(resolve=>{finish=resolve;});
  await act(async()=>globalThis.__gardenCanvas.onMoveBed(bed.id,{xCm:50,yCm:0}));
  await click('Calendar');assert.equal(opened,0);await act(async()=>finish());await click('Open full calendar');assert.equal(opened,1);
  await click('App menu');
  const menuCalendar = [...document.querySelectorAll('dialog nav button')].find(item => item.textContent === 'Calendar');
  assert.ok(menuCalendar);
  await act(async () => menuCalendar.click());
  assert.equal(opened,2);
});

test('garden deletion confirms the named garden, supports cancellation, blocks duplicate requests and retains failures', async () => {
  let calls=0,finish;
  await openBed(bed,{onDeleteGarden:async current=>{calls++;assert.equal(current.id,'garden-a');await new Promise((resolve,reject)=>{finish={resolve,reject};});}});
  await click('Back to garden');await act(async()=>globalThis.__gardenCanvas.onSelect(null));
  await click('More');await click('Delete garden');
  assert.equal(calls,0);assert.match(document.querySelector('dialog h2').textContent,/Delete “Garden”/);
  await click('Keep garden');assert.equal(calls,0);
  await click('More');await click('Delete garden');await click('Delete garden');
  assert.equal(calls,1);assert.equal(button('Close').disabled,true);assert.equal(button('Keep garden').disabled,true);
  await act(async()=>button('Deleting…').click());assert.equal(calls,1);
  await act(async()=>finish.reject(Error('Network failed')));
  assert.match(document.querySelector('[role="alert"]').textContent,/Check your connection/);assert.equal(button('Close').disabled,false);
  await click('Delete garden');assert.equal(calls,2);await act(async()=>finish.resolve());
});

test('garden deletion waits for saves and passes the latest revision; shared editors cannot delete', async () => {
  let finish,deleted;
  await openBed(bed,{onDeleteGarden:async current=>{deleted=current;}});await click('Back to garden');
  await act(async()=>globalThis.__gardenCanvas.onSelect(null));
  globalThis.__editorFixture.save=()=>new Promise(resolve=>{finish=resolve;});
  await act(async()=>globalThis.__gardenCanvas.onMoveBed(bed.id,{xCm:50,yCm:0}));
  await click('More');await click('Delete garden');await click('Delete garden');assert.equal(deleted,undefined);
  await act(async()=>finish());assert.equal(deleted.version,2);assert.equal(deleted.beds[0].xCm,50);
  await click('Close');await act(async()=>root.unmount());root=null;
  await openBed(bed,{onDeleteGarden:async()=>{throw Error('unexpected');}});
  // The owner identity comes from the garden document; render the actual page as a shared editor.
  await act(async()=>root.unmount());root=createRoot(document.getElementById('root'));
  await act(async()=>root.render(createElement(GardenPage,{user:{id:'editor'},garden:{id:'garden-a',ownerId:'owner-a',name:'Shared',dimensions:{widthCm:500,lengthCm:500},beds:[bed],version:1,updatedAt:'2026-01-01'},onSaved(){},onChooseGardens(){},pickerOpen:false,onReload:async()=>{},onDiscardChanges(){},onDeleteGarden:async()=>{throw Error('unexpected');}})));
  await click('More');assert.equal(button('Delete garden'),undefined);
});

test('garden navigation controls focus the selection without writes and switch Pan and Resize modes exclusively', async () => {
  await openBed(); await click('Back to garden');
  const writes = globalThis.__editorFixture.saves.length;
  await click('Focus bed'); assert.deepEqual(globalThis.__gardenCanvas.cameraCommand, { action: 'focus', targetId: bed.id, revision: 1 });
  await click('Zoom in'); assert.equal(globalThis.__gardenCanvas.cameraCommand.action, 'zoom-in');
  await click('Zoom out'); assert.equal(globalThis.__gardenCanvas.cameraCommand.action, 'zoom-out');
  await click('Resize bed'); assert.equal(globalThis.__gardenCanvas.resizing, true);
  await click('Pan view'); assert.equal(globalThis.__gardenCanvas.panning, true); assert.equal(globalThis.__gardenCanvas.resizing, false);
  await click('Resize bed'); assert.equal(globalThis.__gardenCanvas.panning, false); assert.equal(globalThis.__gardenCanvas.resizing, true);
  await act(async () => globalThis.__gardenCanvas.onSelect(null)); assert.equal(button('Focus bed').disabled, true);
  await click('Fit garden'); assert.equal(globalThis.__gardenCanvas.cameraCommand.action, 'fit');
  assert.equal(globalThis.__editorFixture.saves.length, writes);
});

test('plant minimum clearances autosave, show actual gaps, undo/reset and reject incomplete or undersized drafts', async () => {
  await openBed(); await click('Add area');
  assert.equal(document.getElementById('plant-clearance-left').value, '15');
  assert.equal(document.getElementById('plant-clearance-left-actual').textContent, 'Actual: 30 cm');
  assert.match(document.body.textContent, /Area position & size/);
  await type('plant-clearance-left', '50');
  const writes = globalThis.__editorFixture.saves;
  assert.deepEqual(writes.at(-1).beds[0].areaPlan.areas[0].clearancesCm, { left: 50 });
  assert.equal(document.getElementById('plant-clearance-left-actual').textContent, 'Actual: 50 cm');
  assert.equal(document.getElementById('plant-clearance-right-actual').textContent, 'Actual: 15 cm');
  assert.match(document.body.textContent, /Row gaps reach 35 cm/);
  await click('Undo'); assert.equal(document.getElementById('plant-clearance-left').value, '15');
  await click('Redo'); assert.equal(document.getElementById('plant-clearance-left').value, '50');
  const before = writes.length;
  await type('plant-clearance-left', '10'); assert.equal(writes.length, before); assert.match(document.body.textContent, /saved crop minimum \(15 cm\)/);
  await type('plant-clearance-left', ''); assert.equal(writes.length, before); assert.equal(document.getElementById('plant-clearance-left').value, '');
  await click('Back to garden'); assert.ok(button('Keep editing')); await click('Keep editing');
  await click('Reset clearances'); assert.equal(document.getElementById('plant-clearance-left').value, '15');
  assert.equal(writes.at(-1).beds[0].areaPlan.areas[0].clearancesCm, undefined);
  assert.equal(document.getElementById('plant-clearance-left-actual').textContent, 'Actual: 30 cm');
});

test('minimums follow bed edges through row direction changes; summaries and reference refresh use the same saved overrides', async () => {
  await openBed(); await click('Add area');
  await type('plant-clearance-left', '50'); await type('plant-clearance-top', '30'); await type('plant-clearance-bottom', '20');
  const before = structuredClone(globalThis.__editorCanvas.plan.areas[0].clearancesCm);
  await choose('planting-area-direction', 'width');
  assert.deepEqual(globalThis.__editorCanvas.plan.areas[0].clearancesCm, before);
  assert.equal(document.getElementById('plant-clearance-left-actual').textContent, 'Actual: 55 cm');
  await refreshAreaReferences(); assert.deepEqual(globalThis.__editorCanvas.plan.areas[0].clearancesCm, before);
  await click('Summary'); assert.match(document.body.textContent, /Actual clearances:/);
  assert.match(document.body.textContent, /left 55 cm/);
  assert.match(document.body.textContent, /4 plants/);
});

test('choosing a crop with a larger saved minimum retains overrides for correction without saving an invalid layout', async () => {
  const catalogue = { isAdmin: false, families: [{ id: 'family-a', name: 'Family A', notes: '', version: 1, plantSpacingCm: 30, rowSpacingCm: 40 }], rules: [], plants: [
    { id: 'type-a', familyId: 'family-a', name: 'Type A', notes: '', version: 1, plantSpacingCm: 30, rowSpacingCm: 40, borderDistanceCm: 15 },
    { id: 'type-b', familyId: 'family-a', name: 'Type B', notes: '', version: 1, plantSpacingCm: 30, rowSpacingCm: 40, borderDistanceCm: 35 },
  ] };
  await openBed(bed, { catalogue }); await click('Add area'); await type('plant-clearance-top', '20');
  const count = globalThis.__editorFixture.saves.length;
  await choose('planting-crop', 'type-b'); assert.equal(globalThis.__editorFixture.saves.length, count);
  assert.equal(document.getElementById('plant-clearance-top').value, '20'); assert.match(document.body.textContent, /saved crop minimum \(35 cm\)/);
  await click('Reset clearances'); assert.equal(document.getElementById('plant-clearance-top').value, '35');
  assert.equal(globalThis.__editorFixture.saves.at(-1).beds[0].areaPlan.areas[0].plant.id, 'type-b');
});

test('a missing saved seed mixture appears once in the fallback options', async () => {
  const saved = broadcast();
  await openBed({ ...bed, areaPlan: areaPlan(saved) }, { seedMixtures: [] });
  assert.equal([...document.getElementById('seed-mixture').options].filter(option => option.value === saved.sowing.mixture.id).length, 1);
});

test('Suggestions displays automatic family cautions and explicit exceptions without saving; interval warnings remain visible', async () => {
  const options = suggestionOptions();
  const previous = rows({ plant: { ...rows().plant, id: 'old-crop', name: 'Previous crop' } });
  options.historyEvents = [{ id: 'old-event', gardenId: 'garden-a', date: '2025-01-01', order: 1, status: 'completed', kind: 'layout',
    document: { name: 'Garden', dimensions: { widthCm: 500, lengthCm: 500 }, beds: [{ ...bed, areaPlan: areaPlan(previous) }] } }];
  const historical = structuredClone(options.historyEvents);
  await openBed({ ...bed, areaPlan: areaPlan(rows()) }, options); await click('Suggestions');
  const card = () => [...suggestionsPanel().querySelectorAll('article')].find(article => article.querySelector('h5').textContent === 'Type A');
  assert.match(card().textContent, /Automatic rotation caution after Previous crop: same family \(Family A\)/);
  globalThis.__editorFixture.references.rotation_rules = [{ id: 'exception', version: 1, current_family_id: null, current_plant_id: 'type-a', previous_family_id: null, previous_plant_id: 'old-crop', relationship: 'favourable_after', notes: 'Explicit exception' }];
  globalThis.__editorFixture.references.plant_guidance = [{ id: 'care', version: 1, plant_type_id: 'type-a', cultivar_id: null, rotation_years: 3 }];
  await act(async () => window.dispatchEvent(new window.Event('focus')));
  assert.match(card().textContent, /Favourable rotation after Previous crop: Explicit exception/);
  assert.match(card().textContent, /Allow 3 years between crops of this family/);
  assert.doesNotMatch(card().textContent, /Automatic rotation caution/);
  assert.deepEqual(globalThis.__editorFixture.historyEvents, historical); assert.equal(globalThis.__editorFixture.saves.length, 0);
});


test('bed calendar includes its records and garden checkpoints, defaults planning to the bed, and preserves drafts through previews',async()=>{
  await openBed({...bed,areaPlan:areaPlan(rows())});const f=globalThis.__editorFixture;
  const date=new Date().toISOString().slice(0,10),recordedDocument={name:'Garden',dimensions:{widthCm:500,lengthCm:500},beds:[{...bed,areaPlan:areaPlan(rows())}]};
  f.historyDocument=recordedDocument;f.planningAvailable=true;
  f.historyEvents=[{id:'layout',gardenId:'garden-a',order:1,date,title:'Whole garden',notes:'',kind:'layout',document:recordedDocument},{id:'bed-record',gardenId:'garden-a',order:2,date,title:'This bed',notes:'',kind:'bed',bedId:bed.id,document:recordedDocument},{id:'other',gardenId:'garden-a',order:3,date,title:'Other bed record',notes:'',kind:'bed',bedId:'other',document:recordedDocument}];
  f.tasks=[{id:'task-a',gardenId:'garden-a',bedId:bed.id,activityType:'care',plannedDate:date,title:'Water this bed',notes:'',status:'planned',order:1,version:1},{id:'task-b',gardenId:'garden-a',bedId:'other',activityType:'care',plannedDate:date,title:'Water another bed',notes:'',status:'planned',order:2,version:1}];
  await selectArea();await type('planting-plant-spacing','');const drawing=documentNode('[data-testid="bed-canvas"]');
  await click('Calendar');assert.ok(button('View completed event: Whole garden'));assert.ok(button('View completed event: This bed'));assert.equal(button('View completed event: Other bed record'),undefined);
  assert.match(documentNode('[aria-label="Work agenda"]').textContent,/Water this bed/);assert.doesNotMatch(documentNode('[aria-label="Work agenda"]').textContent,/Water another bed/);
  assert.equal(document.getElementById('work-gardens'),null);assert.equal(button('Previous event'),undefined);assert.equal(button('Next event'),undefined);
  assert.deepEqual([...document.querySelectorAll('nav[aria-label="Bed tools"] button[aria-pressed=true]')].map(button=>button.textContent.trim()),['Calendar']);
  await selectArea();assert.equal(document.querySelector('[aria-label="Editor calendar"]'),null);assert.equal(document.getElementById('planting-plant-spacing').value,'');await click('Calendar');
  await click('Plan activity');assert.equal(document.getElementById('task-bed').value,bed.id);await type('task-title','Inspect this bed');
  assert.equal(drawing.closest('[hidden]'),null,'task planning leaves the editable drawing active');await click('Save task');assert.equal(f.taskWrites.length,1);assert.equal(f.taskWrites[0].details.bedId,bed.id);
  await click('View completed event: This bed');assert.ok(drawing.closest('[hidden]'));assert.equal(globalThis.__editorCanvas.readOnly,true);
  await click('Return to current plan');await click('Calendar');assert.equal(documentNode('[data-testid="bed-canvas"]'),drawing);assert.equal(document.getElementById('planting-plant-spacing').value,'');assert.equal(f.saves.length,0);
});
function documentNode(selector){const node=globalThis.document.querySelector(selector);assert.ok(node,selector);return node;}

const mixedOptions = () => ({ catalogue: { isAdmin:false,rules:[],
  families:[{id:'family-a',name:'Family A',notes:'',version:1,plantSpacingCm:30,rowSpacingCm:40}],
  plants:[{id:'type-a',name:'Type A',familyId:'family-a',version:1,notes:'',plantSpacingCm:30,rowSpacingCm:40},
    {id:'type-b',name:'Type B',familyId:'family-a',version:1,notes:'',plantSpacingCm:20,rowSpacingCm:40}],
} });
const currentArea = () => globalThis.__editorCanvas.plan.areas.find(area=>area.id===globalThis.__editorCanvas.selectedId);
const latestPlan = () => globalThis.__editorFixture.saves.at(-1).beds[0].areaPlan;
async function makeMixed(kind='alternating') {
  if (kind === 'sections') {
    const saved = patternArea('sections');
    saved.pattern.entries.forEach((entry,index) => { entry.plant = {...rows().plant, ...(index ? {id:'',name:''} : {})}; entry.plantSpacingCm = index ? 0 : 30; });
    await openBed({...bed,areaPlan:patternPlan(saved)},mixedOptions());
    assert.equal(document.querySelector('#row-pattern option[value="sections"]').disabled,true);
  } else {
    await openBed({...bed,areaPlan:areaPlan(rows())},mixedOptions());
    assert.equal(document.querySelector('#row-pattern option[value="sections"]'),null);
    await choose('row-pattern',kind);
  }
  const second=currentArea().pattern.entries[1];
  await choose(`pattern-${second.id}-crop`,'type-b');
}

test('mixed controls retain incomplete drafts, autosave complete choices and Undo/Redo never downgrade format 6',async()=>{
  await openBed({...bed,areaPlan:areaPlan(rows())},mixedOptions());
  assert.equal(globalThis.__editorFixture.saves.length,0);
  await choose('row-pattern','alternating');
  assert.equal(globalThis.__editorCanvas.plan.version,6);assert.equal(globalThis.__editorFixture.saves.length,0);
  await click('Back to garden');assert.ok(button('Keep editing'));await click('Keep editing');
  const second=currentArea().pattern.entries[1];await choose(`pattern-${second.id}-crop`,'type-b');
  const saved=structuredClone(latestPlan());assert.equal(saved.version,6);assert.equal(saved.areas[0].pattern.entries[1].plant.id,'type-b');
  assert.ok(document.querySelector('h1').parentElement.textContent.includes('15'));
  await click('Undo');assert.equal(globalThis.__editorFixture.saves.length,1,'incomplete pattern is not saved');
  await click('Undo');assert.equal(latestPlan().version,6);assert.equal(latestPlan().areas[0].pattern.kind,'single');
  await click('Redo');await click('Redo');assert.deepEqual(latestPlan(),saved);
  assert.ok(globalThis.__editorFixture.saves.every(document=>document.beds[0].areaPlan.version===6));
});

test('section controls balance lengths, preserve entry IDs while reordering, and add/remove entries as Undo steps',async()=>{
  await makeMixed('sections');
  const first=currentArea().pattern.entries[0],second=currentArea().pattern.entries[1];
  await type(`pattern-length-${first.id}`,'120');
  assert.equal(document.getElementById(`pattern-length-${second.id}`).value,'80');
  assert.deepEqual(latestPlan().areas[0].pattern.entries.map(entry=>entry.lengthWeight),[24,16]);
  await click('Move entry 1 later');
  assert.deepEqual(currentArea().pattern.entries.map(entry=>entry.id),[second.id,first.id]);
  await click('Add section');const added=currentArea().pattern.entries[2];
  assert.equal(latestPlan().areas[0].pattern.entries.length,2,'unset crop stays a draft');
  await choose(`pattern-${added.id}-crop`,'type-b');
  assert.equal(latestPlan().areas[0].pattern.entries.length,3);
  await click('Remove entry 3');assert.equal(currentArea().pattern.entries.length,2);
  await click('Undo');assert.equal(currentArea().pattern.entries[2].id,added.id);
  const before=globalThis.__editorFixture.saves.length;
  await type(`pattern-length-${added.id}`,'0');assert.equal(globalThis.__editorFixture.saves.length,before);
  await click('Undo');assert.equal(currentArea().pattern.entries[2].id,added.id);
});

test('mixed pattern conversion reviews the retained crop, cancels safely and restores the arrangement with Undo',async()=>{
  await makeMixed('sections');const saved=structuredClone(latestPlan());
  await choose('row-pattern','single');assert.ok(document.querySelector('dialog[open]'));
  await click('Keep mixed pattern');assert.deepEqual(latestPlan(),saved);
  await choose('row-pattern','single');await choose('pattern-retained-crop',currentArea().pattern.entries[1].id);await click('Use selected crop');
  assert.equal(currentArea().pattern.kind,'single');assert.equal(currentArea().pattern.plant.id,'type-b');assert.equal(latestPlan().version,6);
  await click('Undo');assert.deepEqual(latestPlan(),saved);
  await choose('area-kind','broadcast');assert.ok(document.querySelector('dialog[open]'));
  await choose('conversion-retained-crop',currentArea().pattern.entries[1].id);await click('Change planting method');
  assert.equal(currentArea().kind,'broadcast');assert.equal(currentArea().sowing.plant.id,'type-b');
  assert.deepEqual(latestPlan(),saved,'missing density does not overwrite saved rows');
  await type('broadcast-density','10');assert.equal(latestPlan().areas[0].sowing.plant.id,'type-b');assert.equal(latestPlan().version,6);
  await click('Undo');await click('Undo');assert.deepEqual(latestPlan(),saved);
});

test('mixed planting is gated until database support is available and existing single crop editing still saves',async()=>{
  await openBed({...bed,areaPlan:areaPlan(rows())},{...mixedOptions(),patternAvailable:false});
  assert.equal(document.querySelector('#row-pattern option[value="alternating"]').disabled,true);
  await choose('row-pattern','alternating');assert.equal(currentArea().plant.id,'type-a');assert.equal(globalThis.__editorFixture.saves.length,0);
  await type('planting-plant-spacing','35');assert.equal(latestPlan().version,5);
});


test('discarding an incomplete first mixed pattern restores format 5 without an autosave upgrade',async()=>{
  await openBed({...bed,areaPlan:areaPlan(rows())},mixedOptions());
  await choose('row-pattern','in-row');assert.equal(globalThis.__editorCanvas.plan.version,6);
  await click('Back to garden');await click('Discard and return');
  assert.equal(globalThis.__editorFixture.saves.length,0);
  await click('Select fixture bed');await click('Edit bed');await selectArea();
  assert.equal(globalThis.__editorCanvas.plan.version,5);assert.equal(document.getElementById('row-pattern').value,'single');
});


test('area Copy/Paste controls work without keyboard shortcuts and preserve mixed snapshots through Undo/Redo',async()=>{
  const area=patternArea('sections');
  await openBed({...bed,widthCm:200,areaPlan:patternPlan(area)},mixedOptions());
  await click('Copy area');await click('Paste area');
  const saved=structuredClone(latestPlan());assert.equal(saved.areas.length,2);
  assert.notEqual(saved.areas[1].id,area.id);assert.notEqual(saved.areas[1].pattern.entries[0].id,area.pattern.entries[0].id);
  assert.deepEqual(saved.areas[1].pattern.entries.map(entry=>entry.plant),area.pattern.entries.map(entry=>entry.plant));
  await click('Undo');assert.equal(latestPlan().areas.length,1);
  await click('Redo');assert.deepEqual(latestPlan(),saved);
});

test('numeric bed resizing scales mixed areas while retaining snapshots, section proportions and clearances',async()=>{
  const area=patternArea('sections',{clearancesCm:{left:20}});
  await openBed({...bed,widthCm:200,lengthCm:300,areaPlan:patternPlan(area)},mixedOptions());
  await click('Settings');await type('bed-width','300');await type('bed-length','400');await click('Save bed');
  const saved=latestPlan().areas[0];assert.equal(saved.widthCm,150);assert.equal(saved.lengthCm,265);
  assert.deepEqual(saved.pattern,area.pattern);assert.deepEqual(saved.clearancesCm,{left:20});
  assert.deepEqual(globalThis.__editorCanvas.plan.areas[0],saved);
});


const replacementOptions=()=>{
  const options=mixedOptions();options.catalogue.plants.push({id:'type-c',name:'Type C',familyId:'family-a',version:1,notes:'',plantSpacingCm:50,rowSpacingCm:60,borderDistanceCm:15});
  options.catalogue.cultivars=[{id:'compact-c',plantTypeId:'type-c',name:'Compact C',version:1,notes:'',plantSpacingCm:10,rowSpacingCm:20,borderDistanceCm:15,livingMulchEnabled:null}];
  return options;
};
const replacementArea=(kind='sections')=>{
  const area=patternArea(kind);
  area.pattern.entries.forEach((entry,index)=>{entry.plant={...snapshot,id:index?'type-b':'type-a',name:index?'Type B':'Type A',borderDistanceCm:15};});
  return area;
};
async function replaceWith(name){
  const article=[...document.querySelectorAll('article[aria-label]')].find(article=>article.getAttribute('aria-label')===name);
  assert.ok(article,`Missing suggestion ${name}`);
  const target=[...article.querySelectorAll('button')].find(button=>button.textContent==='Replace this crop');
  assert.ok(target,`Missing replacement action for ${name}`);assert.equal(target.disabled,false);
  await act(async()=>target.click());
}

test('Suggestions replaces only the chosen section snapshot and preserves spacing, layout, mulch and Undo/Redo',async()=>{
  const area=replacementArea('sections');area.mulch=[{id:'kept-layer',material:straw}];area.clearancesCm={left:20};
  await openBed({...bed,areaPlan:patternPlan(area)},replacementOptions());await click('Suggestions');
  assert.equal(document.getElementById('suggestion-component').value,'a');
  await choose('suggestion-component','b');assert.equal(globalThis.__editorFixture.saves.length,0,'selecting the advice target is write-free');
  assert.equal(suggestionsPanel().querySelector('[data-draft-crop]').textContent, 'Type B');
  await replaceWith('Type C');
  const updated=structuredClone(latestPlan()),expected=structuredClone(patternPlan(area));
  expected.areas[0].pattern.entries[1].plant={id:'type-c',name:'Type C',familyId:'family-a',familyName:'Family A',typeVersion:1,familyVersion:1,borderDistanceCm:15,plantSpacingCm:50,rowSpacingCm:60};
  assert.deepEqual(updated,expected);assert.equal(document.getElementById('suggestion-component').value,'b');
  assert.match(document.body.textContent,/Retained plant gap/);
  await click('Undo');assert.deepEqual(latestPlan(),patternPlan(area));
  await click('Redo');assert.deepEqual(latestPlan(),updated);
  assert.equal((globalThis.__editorFixture.eventWrites??[]).length,0);
  await click('Back to garden');await click('Edit bed');await selectArea();await click('Suggestions');
  assert.equal(currentArea().pattern.entries[1].plant.id,'type-c','replacement survives reopening');
});

test('alternating-row replacement targets one repeated entry and keeps its target through reordering and cultivar replacement',async()=>{
  const area=replacementArea('alternating');area.rowCount=3;
  area.pattern.entries=[area.pattern.entries[0],{...structuredClone(area.pattern.entries[0]),id:'second-a'},area.pattern.entries[1]];
  await openBed({...bed,areaPlan:patternPlan(area)},replacementOptions());await click('Suggestions');
  await choose('suggestion-component','second-a');await click('Edit area');await click('Move entry 2 earlier');await click('Suggestions');
  assert.equal(document.getElementById('suggestion-component').value,'second-a');
  const original=structuredClone(currentArea());await replaceWith('Type C · Compact C');
  const updated=currentArea();assert.deepEqual(updated.pattern.entries[1],original.pattern.entries[1]);assert.deepEqual(updated.pattern.entries[2],original.pattern.entries[2]);
  assert.equal(updated.pattern.entries[0].id,'second-a');assert.equal(updated.pattern.entries[0].plant.cultivarId,'compact-c');
  assert.equal(updated.pattern.entries[0].plantSpacingCm,original.pattern.entries[0].plantSpacingCm);assert.equal(updated.rowCount,3);assert.equal(updated.rowSpacingCm,40);
});

test('Suggestions explains blocked replacements without saving or changing a mixed pattern',async()=>{
  const area=replacementArea(),options=replacementOptions();options.catalogue.plants[2].borderDistanceCm=30;
  await openBed({...bed,areaPlan:patternPlan(area)},options);await click('Suggestions');
  const article=[...document.querySelectorAll('article')].find(article=>article.getAttribute('aria-label')==='Type C');
  assert.match(article.textContent,/different plant positions or counts/);assert.equal(article.querySelector('button'),null);
  assert.equal(globalThis.__editorFixture.saves.length,0);assert.deepEqual(globalThis.__editorCanvas.plan,patternPlan(area));
});

test('stale component actions cannot replace a changed target, changed pattern, removed entry or converted area',async()=>{
  const area=replacementArea('alternating');area.rowCount=3;
  area.pattern.entries=[area.pattern.entries[0],{...structuredClone(area.pattern.entries[0]),id:'second-a'},area.pattern.entries[1]];
  const original=patternPlan(area),writes=[];
  globalThis.__editorFixture={...replacementOptions(),saves:[],save:async()=>{},historyEvents:[],seedMixtures:[]};
  function Harness(){
    const editor=useBedEditor({bed:{...bed,areaPlan:original},userId:'owner-a',onSavePlan:plans=>{writes.push(structuredClone(plans));return null;},beforeLeaving:async()=>null,onBack(){},suggestionContext:{gardenId:'garden-a',enabled:true,revision:'fixture'}});
    globalThis.__componentEditor=editor;return null;
  }
  root=createRoot(document.getElementById('root'));await act(async()=>root.render(createElement(Harness)));
  const api=()=>globalThis.__componentEditor;
  await act(async()=>api().draft.setSelectedId(area.id));
  await act(async()=>api().selectSuggestionComponent('second-a'));
  const stale=structuredClone(api().suggestions.result.candidates.find(candidate=>candidate.id==='type-c'));
  const reject=async()=>{const before=structuredClone(api().draft.plan),count=writes.length;await act(async()=>api().applySuggestion(stale));assert.deepEqual(api().draft.plan,before);assert.equal(writes.length,count);assert.match(api().draft.error,/changed|refreshed/);};
  await act(async()=>api().selectSuggestionComponent('a'));await reject();
  await act(async()=>api().selectSuggestionComponent('second-a'));
  await act(async()=>api().draft.updateArea(area.id,{rowCount:4}));await reject();
  await act(async()=>api().draft.setPlan({...original,areas:[{...area,pattern:{...area.pattern,entries:area.pattern.entries.filter(entry=>entry.id!=='second-a')}}]}));await reject();
  await act(async()=>api().draft.changePattern('single','a'));await reject();
});

test('within-row controls default to Repeat, preserve crop identities, autosave schemes and support Undo/Redo',async()=>{
  await openBed({...bed,areaPlan:areaPlan(rows())},replacementOptions());
  assert.equal(document.querySelector('#row-pattern option[value="sections"]'),null);
  const beforePattern=()=>{const order=[...document.querySelectorAll('select,input')].map(node=>node.id);assert.ok(order.indexOf('planting-area-direction')<order.indexOf('row-pattern'));assert.ok(order.indexOf('planting-row-count')<order.indexOf('row-pattern'));assert.equal(order.filter(id=>id==='planting-row-count').length,1);if(currentArea().pattern?.kind!=='single'&&currentArea().pattern){assert.ok(order.indexOf('planting-row-spacing')>=0&&order.indexOf('planting-row-spacing')<order.indexOf('row-pattern'));assert.equal(order.filter(id=>id==='planting-row-spacing').length,1);}};
  beforePattern();
  await choose('row-pattern','in-row');assert.equal(document.getElementById('in-row-sequence').value,'repeat');beforePattern();
  let entries=currentArea().pattern.entries;
  await choose(`pattern-${entries[1].id}-crop`,'type-b');
  await click('Add crop to sequence');entries=currentArea().pattern.entries;
  await choose(`pattern-${entries[2].id}-crop`,'type-c');
  await type('planting-row-count','1');
  assert.equal(latestPlan().areas[0].rowCount,1,'three crops may use a single row');
  const repeated=structuredClone(latestPlan());
  await choose('in-row-sequence','shifted');assert.equal(latestPlan().areas[0].pattern.sequence,'shifted');
  await choose('in-row-sequence','mirrored');const mirrored=structuredClone(latestPlan());
  assert.deepEqual(mirrored.areas[0].pattern.entries,repeated.areas[0].pattern.entries);
  await click('Undo');assert.equal(latestPlan().areas[0].pattern.sequence,'shifted');
  await click('Undo');assert.deepEqual(latestPlan(),repeated);
  await click('Redo');await click('Redo');assert.deepEqual(latestPlan(),mirrored);
  await click('Move entry 1 later');assert.deepEqual(currentArea().pattern.entries.map(entry=>entry.id),[entries[1].id,entries[0].id,entries[2].id]);
  assert.equal(currentArea().pattern.sequence,'mirrored');
});

test('new within-row choices stay disabled before migration 037 while alternating rows remain available',async()=>{
  await openBed({...bed,areaPlan:areaPlan(rows())},{...mixedOptions(),inRowAvailable:false});
  assert.equal(document.querySelector('#row-pattern option[value="in-row"]').disabled,true);
  assert.equal(document.querySelector('#row-pattern option[value="alternating"]').disabled,false);
  await choose('row-pattern','in-row');assert.equal(currentArea().kind,'rows');assert.equal('pattern' in currentArea(),false);
  assert.equal(globalThis.__editorFixture.saves.length,0);
});

test('mixed editor crop swatches match the sequence legend and stay attached to crops through reorder and Undo',async()=>{
  const area=replacementArea('in-row');
  await openBed({...bed,areaPlan:patternPlan(area)},replacementOptions());
  const swatches=()=>Object.fromEntries(currentArea().pattern.entries.map(entry=>[entry.plant.id,document.getElementById(`pattern-${entry.id}-crop`).closest('li').querySelector('p > span').style.backgroundColor]));
  const before=swatches();assert.equal(new Set(Object.values(before)).size,2);
  const legend=[...document.querySelectorAll('[aria-label="Crop colors"] li')];
  assert.deepEqual(legend.map(item=>item.querySelector('span').style.backgroundColor),Object.values(before));
  assert.equal(globalThis.__editorFixture.saves.length,0,'derived colors never save an upgrade or color preferences');
  await click('Move entry 1 later');assert.deepEqual(swatches(),before);
  await choose('in-row-sequence','mirrored');assert.deepEqual(swatches(),before);
  await click('Undo');await click('Undo');assert.deepEqual(swatches(),before);
  assert.ok(latestPlan().areas[0].pattern.entries.every(entry=>!('cropColorIndex' in entry)));
});

test('all garden beds share one distinct crop palette in single and mixed editor controls',async()=>{
  const mixed=replacementArea('alternating');Object.assign(mixed,{widthCm:300,rowCount:8});
  mixed.pattern.entries=Array.from({length:8},(_,index)=>({id:`entry-${index}`,plant:{...snapshot,id:index?`extra-${index}`:'type-a',name:index?`Extra ${index}`:'Type A',borderDistanceCm:15},plantSpacingCm:30}));
  const other={...bed,id:'other-bed',xCm:150,widthCm:300,areaPlan:patternPlan(mixed)};
  const third={...bed,id:'third-bed',yCm:250,areaPlan:areaPlan(rows({plant:{...snapshot,id:'type-b',name:'Type B'}}))};
  await openBed({...bed,areaPlan:areaPlan(rows())},{...mixedOptions(),otherBeds:[other,third]});
  const singleColor=()=>[...document.querySelectorAll('aside[aria-label="Areas"] span[aria-hidden="true"][style]')].find(span=>span.style.backgroundColor)?.style.backgroundColor;
  const first=singleColor();assert.ok(first);
  await click('Back to garden');await act(async()=>globalThis.__gardenCanvas.onSelect('other-bed'));await click('Edit bed');await selectArea();
  const colors=mixed.pattern.entries.map(entry=>document.getElementById(`pattern-${entry.id}-crop`).closest('li').querySelector('p > span').style.backgroundColor);
  assert.equal(new Set(colors).size,8);assert.equal(colors[0],first,'the same crop retains its color in another bed and pattern');
  await click('Back to garden');await act(async()=>globalThis.__gardenCanvas.onSelect('third-bed'));await click('Edit bed');await selectArea();
  assert.equal(new Set([...colors,singleColor()]).size,9,'the ninth crop must not reuse the first eight colors');
  assert.equal(globalThis.__editorFixture.saves.length,0,'global colors are derived without rewriting the garden');
});


test('Italian editor controls preserve unsaved bed fields, names and saved crop references across locale changes', async () => {
  await openBed(); await click('Settings');
  await type('bed-name', 'My own bed <&>'); await type('bed-width', '145');
  await renderEditorLocale('it-IT');
  assert.equal(document.documentElement.lang, 'it');
  assert.equal(document.getElementById('bed-name').value, 'My own bed <&>');
  assert.equal(document.getElementById('bed-width').value, '145');
  assert.match(document.querySelector('label[for="bed-width"]').textContent, /Larghezza/);
  assert.ok(button('Salva proda'));
  assert.equal(globalThis.__editorFixture.saves.length, 0);
  await type('bed-name', ''); await click('Salva proda');
  assert.match(document.getElementById('bed-error').textContent, /Inserisci/);
  await type('bed-name', 'My own bed <&>'); await click('Salva proda');
  assert.equal(globalThis.__editorFixture.saves.at(-1).beds[0].name, 'My own bed <&>');
  await click('Torna all’orto');
  assert.ok(button('Aggiungi proda') || button('Modifica proda'));
  assert.ok(document.querySelector('nav[aria-label="Vista dell’orto"]'));
});

test('Italian mixed controls retain canonical Repeat, Shifted and Mirrored values through saves and Undo/Redo', async () => {
  const original = patternPlan(patternArea('in-row'));
  await openBed({ ...bed, areaPlan: original }, { locale: 'it-IT' });
  await selectArea();
  const label = id => document.querySelector(`label[for="${id}"]`).textContent;
  assert.match(label('planting-area-direction'), /Direzione delle file/);
  assert.match(label('planting-row-count'), /Numero di file/);
  assert.match(label('planting-row-spacing'), /Distanza desiderata tra le file/);
  assert.match(label('row-pattern'), /Schema/);
  assert.deepEqual([...document.getElementById('in-row-sequence').options].map(option => option.value), ['repeat', 'shifted', 'mirrored']);
  assert.deepEqual([...document.getElementById('in-row-sequence').options].map(option => option.textContent.split(' — ')[0]), ['Ripetuto', 'Sfalsato', 'Speculare']);
  assert.match(document.getElementById('selected-area-name').textContent, /Piante alternate/);
  assert.match(document.getElementById('selected-area-name').textContent, /Crop a/);
  assert.equal(globalThis.__editorFixture.saves.length, 0);
  for (const sequence of ['shifted', 'mirrored']) {
    await choose('in-row-sequence', sequence);
    const saved = globalThis.__editorFixture.saves.at(-1).beds[0].areaPlan;
    assert.equal(saved.areas[0].pattern.sequence, sequence);
    assert.deepEqual(saved.areas[0].pattern.entries, original.areas[0].pattern.entries);
  }
  await click('Annulla');
  assert.equal(globalThis.__editorFixture.saves.at(-1).beds[0].areaPlan.areas[0].pattern.sequence, 'shifted');
  await click('Ripeti');
  assert.equal(globalThis.__editorFixture.saves.at(-1).beds[0].areaPlan.areas[0].pattern.sequence, 'mirrored');
  const savedCount = globalThis.__editorFixture.saves.length;
  const spacingId = `pattern-spacing-${original.areas[0].pattern.entries[0].id}`;
  await type(spacingId, '');
  assert.match(document.body.textContent, /Voce dello schema non valida/);
  await renderEditorLocale('en');
  assert.equal(document.getElementById(spacingId).value, '');
  assert.equal(globalThis.__editorFixture.saves.length, savedCount);
  assert.match(document.body.textContent, /Invalid row component/);
  await renderEditorLocale('it');
  assert.equal(document.getElementById(spacingId).value, '');
  assert.match(document.body.textContent, /Voce dello schema non valida/);
  assert.equal(globalThis.__editorFixture.saves.length, savedCount);
});

test('Italian planting controls include single crops, broadcast quantities, clearances and destructive confirmations', async () => {
  await openBed({ ...bed, areaPlan: patternPlan(patternArea('single')) }, { locale: 'it' });
  await selectArea();
  assert.equal(document.getElementById('row-pattern').selectedOptions[0].textContent, 'Coltura singola');
  assert.match(document.querySelector('label[for="plant-clearance-left"]').textContent, /Sinistra/);
  await choose('area-kind', 'broadcast');
  assert.equal(document.getElementById('area-kind').value, 'broadcast');
  assert.match(document.querySelector('label[for="broadcast-density"]').textContent, /Densità di semina/);
  await type('broadcast-density', '3');
  assert.equal(globalThis.__editorFixture.saves.at(-1).beds[0].areaPlan.areas[0].density, 3);
  await act(async () => globalThis.__editorCanvas.onSelect(null));
  await click('Elimina tutte le aree');
  assert.match(document.querySelector('dialog').textContent, /Eliminare tutte le aree di questa proda/);
  await click('Mantieni le aree');
  assert.equal(globalThis.__editorCanvas.plan.areas[0].kind, 'broadcast');
});


test('garden save failures display the active language without changing or retrying the queued document', async () => {
  await openBed(bed, { locale: 'it' });
  globalThis.__editorFixture.save = async () => { throw { code: '42501' }; };
  await click('Aggiungi area');
  assert.match(document.body.textContent, /Non hai il permesso di accedere a questo orto/);
  assert.match(document.body.textContent, /Le modifiche attuali non sono salvate/);
  const saved = structuredClone(globalThis.__editorFixture.saves);
  await renderEditorLocale('en');
  assert.match(document.body.textContent, /You do not have permission to access this garden/);
  assert.deepEqual(globalThis.__editorFixture.saves, saved);
});

test('Italian garden action dialogs translate permissions and preserve user names literally', async () => {
  root = createRoot(document.getElementById('root'));
  const name = 'My garden <$&>';
  await act(async () => root.render(createElement(I18nProvider, { locale: 'it-IT' },
    createElement(DeleteGardenDialog, { name, onDelete: async () => { throw { code: '42501' }; }, onCancel: () => {} }),
    createElement(GardenSharingPanel, { gardenId: 'garden-a', isOwner: false }))));
  assert.equal(document.querySelector('dialog h2').textContent, `Eliminare «${name}»?`);
  assert.match(document.body.textContent, /Solo il proprietario può aggiungere o rimuovere persone/);
  await click('Elimina orto');
  assert.match(document.querySelector('dialog [role="alert"]').textContent, /Non hai il permesso/);
  assert.ok(button('Mantieni orto'));
});


test('catalogue language updates change mixed crop labels without autosaving or rewriting saved snapshots', async () => {
  const original = patternPlan(patternArea('in-row'));
  const translations = original.areas[0].pattern.entries.map((entry,index) => ({ entity:'plant_types',entry_id:entry.plant.id,locale:'it',source_version:entry.plant.typeVersion,source_fields:{name:entry.plant.name},version:1,fields:{name:`Coltura ${index+1}`} }));
  await openBed({ ...bed, areaPlan: original }, { locale:'it', translationData:{entries:[],translations,isAdmin:true} });
  await selectArea();
  assert.match(document.getElementById('selected-area-name').textContent, /Coltura 1/);
  assert.equal(globalThis.__editorFixture.saves.length,0);
  await act(async()=>currentTranslations.saved({...translations[0],version:2,fields:{name:'Coltura aggiornata'}}));
  assert.match(document.getElementById('selected-area-name').textContent,/Coltura aggiornata/);
  assert.deepEqual(globalThis.__editorCanvas.plan, original);
  assert.equal(globalThis.__editorFixture.saves.length,0);
  await renderEditorLocale('en');assert.match(document.getElementById('selected-area-name').textContent,/Crop a/);
  await renderEditorLocale('it');await choose('in-row-sequence','shifted');
  const saved=globalThis.__editorFixture.saves.at(-1).beds[0].areaPlan;
  assert.equal(saved.areas[0].pattern.sequence,'shifted');
  assert.deepEqual(saved.areas[0].pattern.entries,original.areas[0].pattern.entries);
});
