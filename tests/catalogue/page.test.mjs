import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { test, after, afterEach } from 'node:test';
import { pathToFileURL } from 'node:url';

import { JSDOM } from 'jsdom';
import { build } from 'vite';

const directory = await mkdtemp(resolve('node_modules/.tmp/catalogue-page-'));
const fixtures = {
  cataloguePhotoRepository: `
    export const stageCataloguePhoto = async (id, file) => {
      const fixture=globalThis.__page;
      (fixture.photos ??= []).push({id, type:file.type});
      return 'catalogue/'+id;
    };`,
  photoRepository: `
    export const downloadPhoto = async () => new Blob(['photo'], {type:'image/webp'});`,
  photoStorage: `
    export const photoError = () => undefined;`,
  preparePhoto: `export const preparePhoto = async file => new File([file], 'photo.webp', {type:'image/webp'});`,
  groundRepository: `
    export const useGroundCatalogue = () => ({ data: globalThis.__page.ground, retry() {} });
    export const saveGroundCatalogue = async (table, details, current) => {
      const fixture=globalThis.__page;
      fixture.writes.push({table, details, current});
      const saved = {...current,...details,id:current?.id??'new-product',version:(current?.version??0)+1};
      fixture.ground.products = [...fixture.ground.products.filter(item=>item.id!==saved.id),saved];
      return saved;
    };
    export const removePreparationRate = async () => {};`,
  catalogueRemovalRepository: `
    import { GardenStorageError } from ${JSON.stringify(resolve('src/features/gardens/gardenErrors.ts'))};
    export const removeCatalogueEntry = async (kind, current) => {
      const data = globalThis.__page; data.removals ??= []; data.removals.push({ kind, current });
      if (data.removalError) throw new GardenStorageError('Dependency', false, data.removalErrorKey ?? 'catalogue.removalInUse');
      if (data.removalWait) await data.removalWait;
      if (kind === 'seed_mixture') data.mixtures = data.mixtures.filter(item => item.id !== current.id);
      else if (kind === 'mulch_category') data.references.mulch_categories = data.references.mulch_categories.filter(item => item.id !== current.id);
      else { const table = kind === 'plant_family' ? 'families' : 'plants'; data.catalogue[table] = data.catalogue[table].filter(item => item.id !== current.id); }
    };`,
  catalogueRepository: `
    export const loadCatalogue = async () => structuredClone(globalThis.__page.catalogue);
    const save = async (table, details, current) => {
      globalThis.__page.writes.push({ table, details, current });
      const saved = { ...details, id: current?.id ?? 'new', version: (current?.version ?? 0) + 1 };
      if (table === 'families') {
        const data = globalThis.__page;
        data.catalogue.families = [...data.catalogue.families.filter(item => item.id !== saved.id), saved];
        data.references.plant_families = [...data.references.plant_families.filter(item => item.id !== saved.id), { ...saved, plant_spacing_cm: saved.plantSpacingCm, row_spacing_cm: saved.rowSpacingCm }];
      }
      return saved;
    };
    export const saveFamily = (...args) => save('families', ...args);
    export const savePlant = (...args) => save('plants', ...args);
    export const saveRule = (...args) => save('rules', ...args);`,
  cropEditorRepository: `
    import { cropChanges,cropDetailsPayload } from ${JSON.stringify(resolve('src/features/catalogue/cropEditor.ts'))};
    export const saveCropEditor=async(cropId,cultivarId,version,cropVersion,draft,initial,photoPath)=>{
      if(globalThis.__page.saveWait) await globalThis.__page.saveWait;
      if(globalThis.__page.saveError) throw {code:'40001'};
      globalThis.__page.writes.push({table:'crop_editor',cropId,cultivarId,version,cropVersion,details:cropDetailsPayload(draft),changes:cropChanges(draft,initial,cropId,cultivarId),...(photoPath === undefined ? {} : {photoPath})});
      if (photoPath !== undefined) globalThis.__page.references.plant_cultivars.find(row=>row.id===cultivarId).photo_path=photoPath;
      globalThis.__page.afterCropSave?.(draft);
    };`,
  seedMixtureRepository: `
    export const loadSeedMixtures = async () => { if(globalThis.__page.mixtureLoadError) throw Error('Offline'); return structuredClone(globalThis.__page.mixtures); };
    export const saveSeedMixture = async (details, current) => {
      if (globalThis.__page.saveError) throw { code: '40001' };
      globalThis.__page.writes.push({ table: 'seed_mixtures', details, current });
      const row = { ...details, id: current?.id ?? 'new-mix', version: (current?.version ?? 0) + 1 };
      globalThis.__page.mixtures = [...globalThis.__page.mixtures.filter(item => item.id !== row.id), row];
      globalThis.__page.afterMixtureSave?.(); return row.id;
    };`,
  referenceRepository: `
    export const loadReferenceData = async () => { if(globalThis.__page.referenceError) throw new Error('Offline'); return structuredClone(globalThis.__page.references); };
    export const saveReference = async (table, details, current, windows) => {
      if (globalThis.__page.saveError) throw { code: '40001' };
      globalThis.__page.writes.push({ table, details, current, windows });
      return { ...details, id: current?.id ?? 'new-reference', version: (current?.version ?? 0) + 1 };
    };
    export const removeCultivar = async () => {};`,
  mulchCatalogueRepository: `
    export const loadMulchCatalogue = async () => structuredClone(globalThis.__page.mulch);
    export const saveMulchType = async (details, current) => {
      if (globalThis.__page.saveWait) await globalThis.__page.saveWait;
      if (globalThis.__page.saveError) throw { code: '40001' };
      globalThis.__page.writes.push({ table: 'mulch', details, current });
      return { ...details, id: current?.id ?? 'new', version: (current?.version ?? 0) + 1 };
    };
    export const removeMulchType = async () => {};`,
  useGardens: 'export const useGardens = () => globalThis.__page.store;',
  gardenRepository: `export const listGardens=async()=>structuredClone(globalThis.__page.store?.gardens??[]);
    export const loadGarden=async id=>{const data=globalThis.__page;if(data.gardenLoadError)throw Error('Garden unavailable');return structuredClone(data.documents?.[id]??data.store.active)};`,
  historyRepository: `export const loadGardenEvent=async(gardenId,id)=>{const p=globalThis.__page;return {...p.workEvents.find(e=>e.id===id),document:p.documents?.[gardenId]??p.store.active}};`,
  taskRepository: `import {GardenStorageError} from ${JSON.stringify(resolve('src/features/gardens/gardenErrors.ts'))};
    export const taskError=error=>error instanceof Error?error:new GardenStorageError('Task request failed');
    export const loadWork=async ids=>{const p=globalThis.__page;p.workReads??=[];p.workReads.push(ids);if(p.workGate)await p.workGate;if(p.workError)throw Error('Work unavailable');return structuredClone({tasks:(p.tasks??[]).filter(t=>ids.includes(t.gardenId)),events:(p.workEvents??[]).filter(e=>ids.includes(e.gardenId)),planningAvailable:p.planningAvailable??true,checklistAvailable:p.checklistAvailable??true})};`,
  GardenPage: `import { createElement, useEffect, useState } from 'react';
    import { WorkspaceNav } from ${JSON.stringify(resolve('src/shared/navigation/WorkspaceNavigation.tsx'))};
    export function GardenPage({ pickerOpen, onChooseGardens, onOpenCalendar }) {
      const [draft, setDraft] = useState(0);
      useEffect(() => { globalThis.__page.mounts++; }, []);
      return createElement('main', { 'data-testid': 'garden', 'data-paused': pickerOpen },
        createElement('p', { id: 'draft-value' }, String(draft)),
        createElement('button', { onClick: () => setDraft(draft + 1) }, 'Edit fixture plan'),
        createElement('button', { onClick: onChooseGardens }, 'Your gardens'),
        createElement('button', {onClick:onOpenCalendar}, 'Calendar'), createElement(WorkspaceNav));
    }`,
  GardenTimelinePage: `export { GardenPage as GardenTimelinePage } from './GardenPage.mjs';`,
  AccountPanel: 'export const AccountPanel = () => null;',
};
const aliases = {};
for (const [name, source] of Object.entries(fixtures)) {
  aliases[name] = join(directory, `${name}.mjs`);
  await writeFile(aliases[name], source);
}
const dom = new JSDOM('<!doctype html><div id="root"></div>', { url: 'http://localhost/' });
for (const key of [
  'window',
  'document',
  'HTMLElement',
  'Element',
  'HTMLInputElement',
  'HTMLSelectElement',
  'HTMLTextAreaElement',
  'Event',
])
  globalThis[key] = dom.window[key];
globalThis.requestAnimationFrame = (callback) => {
  callback();
  return 0;
};
window.HTMLElement.prototype.scrollIntoView = function () {};
window.HTMLDialogElement.prototype.showModal = function () {
  this.setAttribute('open', '');
};
window.HTMLDialogElement.prototype.close = function () {
  this.removeAttribute('open');
};
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const { act, createElement } = await import('react');
const { createRoot } = await import('react-dom/client');
const built = await build({
  configFile: false,
  envFile: false,
  logLevel: 'silent',
  plugins: [
    {
      name: 'page-fixtures',
      enforce: 'pre',
      resolveId(source) {
        return Object.entries(aliases).find(([name]) => source.endsWith('/' + name))?.[1];
      },
    },
  ],
  build: {
    write: false,
    minify: false,
    lib: { entry: 'tests/catalogue/page-ui-modules.ts', formats: ['es'] },
    rolldownOptions: { external: ['react', 'react-dom', 'react/jsx-runtime'] },
  },
});
const output = (Array.isArray(built) ? built[0] : built).output;
const file = join(directory, 'ui.mjs');
await writeFile(file, output.find((item) => item.type === 'chunk').code);
const { CataloguePage, GardensWorkspace, GrowingCalendar, CatalogueTranslationsProvider, I18nProvider } = await import(
  pathToFileURL(file).href
);
let root;
afterEach(async () => {
  if (root) await act(async () => root.unmount());
  root = null;
  window.sessionStorage.clear();
});
after(async () => {
  dom.window.close();
  await rm(directory, { recursive: true, force: true });
});
const button = (text) =>
  [...document.querySelectorAll('button')].find(
    (item) =>
      (item.textContent.trim() === text || item.getAttribute('aria-label') === text) && !item.closest('[hidden]'),
  );
async function click(text) {
  if (!button(text) && ['Gardens', 'Catalogue', 'Calendar'].includes(text) && button('Menu'))
    await act(async () => button('Menu').click());
  assert.ok(button(text), 'Missing ' + text);
  await act(async () => button(text).click());
}
async function clickIn(headingId, label) {
  const section = document.getElementById(headingId).closest('section');
  const target = [...section.querySelectorAll('button')].find((item) => item.textContent.trim() === label);
  assert.ok(target, `Missing ${label} in ${headingId}`);
  await act(async () => target.click());
}
async function change(id, value) {
  if (id === 'catalogue-section') {
    const labels = {
      families: 'Families',
      plants: 'Crops',
      plant_cultivars: 'Cultivars',
      seed_mixtures: 'Seed mixtures',
      calendar_profiles: 'Configure calendars',
      calendar_coverage: 'Configure calendar coverage',
      plant_calendar_entries: 'Growing calendar',
      materials: 'Mulch materials',
      mulch_categories: 'Configure mulch categories',
    };
    const group = ['families', 'plants', 'plant_cultivars', 'seed_mixtures'].includes(value)
      ? 'Plants'
      : ['materials', 'mulch_categories'].includes(value)
        ? 'Mulch'
        : 'Calendar';
    await click(group);
    const target = [...document.querySelectorAll('[aria-label="Catalogue sections"] button')].find(
      (item) => item.textContent.trim() === labels[value],
    );
    assert.ok(target, 'Missing section ' + value);
    await act(async () => target.click());
    return;
  }
  const element = document.getElementById(id);
  assert.ok(element, 'Missing ' + id);
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      element.tagName === 'SELECT'
        ? window.HTMLSelectElement.prototype
        : element.tagName === 'TEXTAREA'
          ? window.HTMLTextAreaElement.prototype
          : window.HTMLInputElement.prototype,
      'value',
    ).set.call(element, value);
    element.dispatchEvent(new window.Event(element.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
  });
}
function fixture(isAdmin = true) {
  const family = { id: 'family', name: 'Cucurbitaceae', notes: '', plantSpacingCm: 100, rowSpacingCm: 120, version: 1 };
  const crop = {
    ...family,
    id: 'crop',
    name: 'Watermelon',
    familyId: family.id,
    borderDistanceCm: 15,
    livingMulchEnabled: false,
  };
  const references = Object.fromEntries(
    [
      'plant_cultivars',
      'plant_guidance',
      'plant_depths',
      'calendar_profiles',
      'calendar_coverage',
      'plant_calendar_entries',
      'rotation_rules',
      'mulch_categories',
      'calendar_windows',
    ].map((table) => [table, []]),
  );
  Object.assign(references, {
    isAdmin,
    plant_types: [
      {
        ...crop,
        family_id: family.id,
        scientific_name: '',
        plant_spacing_cm: 100,
        row_spacing_cm: 120,
        border_distance_cm: 15,
        living_mulch_enabled: false,
      },
    ],
    plant_families: [{ ...family, plant_spacing_cm: 100, row_spacing_cm: 120 }],
    plant_cultivars: [{ id: 'cultivar', name: 'Crimson Sweet', plant_type_id: crop.id, notes: '', version: 1 }],
    plant_guidance: [
      { id: 'care', plant_type_id: crop.id, cultivar_id: null, sun_requirement: 'full_sun', version: 1 },
    ],
    plant_depths: [
      {
        id: 'depth',
        plant_type_id: crop.id,
        cultivar_id: null,
        planting_method: 'seed',
        depth_cm: 2,
        notes: '',
        version: 1,
      },
    ],
    calendar_profiles: [{ id: 'calendar', name: 'Italy', code: 'italy', notes: '', version: 1 }],
    calendar_coverage: [
      { id: 'coverage', calendar_profile_id: 'calendar', country_code: 'IT', region_code: 'IT-25', version: 1 },
    ],
    plant_calendar_entries: [
      {
        id: 'entry',
        calendar_profile_id: 'calendar',
        plant_type_id: crop.id,
        cultivar_id: null,
        activity: 'direct_sowing',
        planting_method: 'seed',
        notes: '',
        version: 1,
      },
    ],
    calendar_windows: [{ id: 'window', calendar_entry_id: 'entry', start_month: 4, end_month: 6, version: 1 }],
    rotation_rules: [
      {
        id: 'rotation',
        current_family_id: family.id,
        previous_plant_type_id: crop.id,
        relationship: 'avoid_after',
        notes: '',
        version: 1,
      },
    ],
    mulch_categories: [{ id: 'category', name: 'Organic', code: 'organic', notes: '', version: 1 }],
  });
  return {
    ground: {
      isAdmin,
      categories: [{ id: 'products-organic', name: 'Organic', version: 1 }],
      products: [
        { id: 'product', name: 'Compost tea', category_id: 'products-organic', notes: '', archived: false, version: 1 },
      ],
    },
    catalogue: {
      isAdmin,
      families: [family],
      plants: [crop],
      cultivars: references.plant_cultivars.map((row) => ({
        ...row,
        plantTypeId: row.plant_type_id,
        plantSpacingCm: null,
        rowSpacingCm: null,
        borderDistanceCm: null,
        livingMulchEnabled: null,
      })),
      rules: [],
    },
    references,
    mulch: {
      isAdmin,
      categories: references.mulch_categories,
      types: [{ id: 'straw', name: 'Straw', notes: '', categoryId: 'category', version: 1 }],
    },
    mixtures: [
      {
        id: 'mix',
        name: 'Cover mix',
        notes: '',
        version: 3,
        components: [{ plantTypeId: crop.id, cultivarId: 'cultivar', percentage: 100 }],
      },
    ],
    writes: [],
    mounts: 0,
  };
}
async function open(Component, props, data = fixture()) {
  globalThis.__page = data;
  root = createRoot(document.getElementById('root'));
  await act(async () => root.render(createElement(Component, props)));
}
const sections = [
  'families',
  'plants',
  'plant_cultivars',
  'seed_mixtures',
  'calendar_profiles',
  'calendar_coverage',
  'plant_calendar_entries',
  'materials',
  'mulch_categories',
];

test('grouped navigation protects unsaved edits, handles failed saves, and permits discard', async () => {
  let backs = 0;
  const data = fixture();
  await open(CataloguePage, { userId: 'admin', onBack: () => backs++ }, data);
  assert.deepEqual(
    [...document.querySelectorAll('[aria-label="Catalogue groups"] button')].map((item) => item.textContent),
    ['Plants', 'Mulch', 'Products', 'Data'],
  );
  await change('catalogue-section', 'plants');
  await click('Edit');
  await change('details-name', 'Changed');
  await click('Back to catalogue');
  assert.equal(backs, 0);
  await click('Stay');
  assert.equal(document.getElementById('details-name').value, 'Changed');
  data.saveError = true;
  await click('Back to catalogue');
  await click('Save and leave');
  assert.equal(backs, 0);
  assert.equal(document.getElementById('details-name').value, 'Changed');
  await click('Stay');
  data.saveError = false;
  await click('Back to catalogue');
  await click('Save and leave');
  assert.equal(backs, 0);
  await click('Back to gardens');
  assert.equal(backs, 1);
  assert.equal(data.writes.at(-1).details.name, 'Changed');
  await click('Edit');
  await change('details-name', 'Discard me');
  await click('Mulch');
  await click('Discard and leave');
  assert.ok(button('Add mulch type'));
  await change('catalogue-section', 'plants');
  assert.equal(document.getElementById('details-name').value, 'Watermelon');
});

test('ordinary users browse groups without administrator configuration or editing controls', async () => {
  await open(CataloguePage, { userId: 'reader', onBack: () => {} }, fixture(false));
  assert.deepEqual(
    [...document.querySelectorAll('[aria-label="Catalogue groups"] button')].map((item) => item.textContent),
    ['Plants', 'Mulch', 'Products'],
    'catalogue transfer is for administrators only',
  );
  for (const group of ['Plants', 'Mulch', 'Products']) {
    await click(group);
    assert.equal(button('Edit'), undefined);
    assert.equal(button('Remove'), undefined);
    assert.equal(
      [...document.querySelectorAll('[aria-label="Catalogue sections"] button')].some((item) =>
        item.textContent.startsWith('Configure'),
      ),
      false,
    );
  }
  assert.equal(globalThis.__page.writes.length, 0);
});

function withStore(active) {
  const data = fixture();
  data.store = {
    active,
    gardens: active ? [active] : [],
    editorVersion: 1,
    loading: false,
    error: '',
    remember() {},
    async choose() {},
    async create() {},
    async refresh() {},
    retry() {},
  };
  return data;
}
test('workspace opens a dedicated catalogue and returns without remounting or losing the editor draft', async () => {
  const active = {
    beds: [],
    id: 'garden',
    name: 'Kitchen garden',
    ownerId: 'admin',
    dimensions: { widthCm: 500, lengthCm: 500 },
  };
  await open(GardensWorkspace, { user: { id: 'admin' } }, withStore(active));
  await click('Edit fixture plan');
  await click('Your gardens');
  assert.equal(
    [...document.querySelectorAll('dialog button')].some((b) => b.textContent.trim() === 'Catalogue'),
    false,
  );
  assert.equal(document.querySelectorAll('dialog button[aria-label^="Switch to"]').length, 0);
  await click('Close');
  await click('Catalogue');
  assert.equal(document.querySelector('dialog'), null);
  const editor = document.querySelector('[data-testid="garden"]');
  assert.ok(editor.closest('[hidden]'));
  assert.ok(editor.closest('[inert]'));
  assert.equal(editor.dataset.paused, 'true');
  assert.equal(document.querySelector('h1').textContent, 'Catalogue');
  await change('catalogue-section', 'materials');
  await click('Back to garden');
  assert.equal(document.querySelector('dialog'), null);
  assert.equal(document.querySelector('[data-testid="garden"]'), editor);
  assert.equal(editor.closest('[hidden]'), null);
  assert.equal(editor.dataset.paused, 'false');
  assert.equal(document.getElementById('draft-value').textContent, '1');
  assert.equal(globalThis.__page.mounts, 1);
});

test('catalogue is available before creating a garden', async () => {
  await open(GardensWorkspace, { user: { id: 'admin' } }, withStore(null));
  assert.equal(button('Plant catalogue'), undefined);
  assert.equal(button('Mulch catalogue'), undefined);
  assert.equal(button('Catalogue'), undefined);
  assert.ok(button('App menu'));
  await click('Catalogue');
  assert.ok(document.querySelector('[aria-label="Catalogue groups"]'));
  await click('Back to gardens');
  assert.ok(button('Create a garden'));
  assert.equal(document.querySelector('dialog'), null);
});

test('reload reopens Catalogue and Back returns to the garden', async () => {
  const active = {
    beds: [],
    id: 'garden',
    name: 'Kitchen garden',
    ownerId: 'admin',
    dimensions: { widthCm: 500, lengthCm: 500 },
  };
  const props = { user: { id: 'admin' } };
  await open(GardensWorkspace, props, withStore(active));
  await click('Catalogue');
  await act(async () => root.unmount());
  await open(GardensWorkspace, props, withStore(active));
  assert.equal(document.querySelector('h1').textContent, 'Catalogue');
  await click('Back to garden');
  assert.equal(document.querySelector('[data-testid="garden"]').closest('[hidden]'), null);
});

test('Help is available without a garden and its search and index find and focus topics', async () => {
  await open(GardensWorkspace, { user: { id: 'admin' } }, withStore(null));
  const menu = button('App menu');
  await click('App menu');
  await click('Help');
  const page = document.querySelector('[data-workspace-screen="help"]');
  const index = page.querySelector('nav');
  const indexToggle = page.querySelector('button[aria-controls="guide-topic-list"]');
  const topics = index.querySelectorAll('button').length;
  assert.ok(page.querySelector('aside').contains(index));
  assert.equal(page.querySelector('[data-page-scroll]').contains(index), false);
  assert.match(page.querySelector('section').textContent, /garden planner and work log.*Actual state.*Record done/s);
  assert.equal(document.activeElement, page.querySelector('h1'));
  assert.equal(document.querySelector('dialog'), null);
  assert.ok(menu.closest('[inert]'));
  assert.equal(indexToggle.getAttribute('aria-expanded'), 'false');
  await click('Topic index');
  assert.equal(indexToggle.getAttribute('aria-expanded'), 'true');
  await change('guide-search', 'CONFIRMED email');
  assert.equal(index.querySelectorAll('button').length, 1);
  assert.equal(page.querySelector('[role="status"]').textContent, '1 matching topic');
  await click('Share a garden and recover saves');
  assert.equal(document.activeElement, document.getElementById('guide-topic-sharing'));
  assert.equal(indexToggle.getAttribute('aria-expanded'), 'false');
  await change('guide-search', 'no-such-topic');
  assert.match(page.querySelector('[role="status"]').textContent, /No matching topics/);
  assert.equal(page.querySelector('nav'), null);
  await click('Clear search');
  assert.equal(page.querySelectorAll('nav button').length, topics);
  assert.equal(document.activeElement, document.getElementById('guide-search'));
  await click('Back to previous screen');
  assert.equal(document.querySelector('[data-workspace-screen="help"]'), null);
  assert.equal(document.activeElement, menu);
  assert.ok(button('Create a garden'));
});

test('opening Help keeps an unsaved catalogue form and the original navigation guard', async () => {
  const data = fixture();
  await open(CataloguePage, { userId: 'admin', onBack() {} }, data);
  await click('Edit');
  await change('catalogue-entry-name', 'Unsaved family');
  const field = document.getElementById('catalogue-entry-name');
  await click('App menu');
  await click('Help');
  assert.equal(document.querySelector('dialog'), null);
  assert.ok(field.closest('[inert]'));
  await click('Back to previous screen');
  assert.equal(document.getElementById('catalogue-entry-name'), field);
  assert.equal(field.value, 'Unsaved family');
  assert.equal(data.writes.length, 0);
  await click('Mulch');
  assert.match(document.querySelector('dialog').textContent, /Unsaved changes/);
  await click('Stay');
  assert.equal(field.value, 'Unsaved family');
});

test('direct garden catalogue navigation returns straight to the preserved draft', async () => {
  const active = {
    beds: [],
    id: 'garden',
    name: 'Kitchen garden',
    ownerId: 'admin',
    dimensions: { widthCm: 500, lengthCm: 500 },
  };
  await open(GardensWorkspace, { user: { id: 'admin' } }, withStore(active));
  await click('Edit fixture plan');
  const editor = document.querySelector('[data-testid="garden"]');
  await click('Catalogue');
  assert.equal(document.querySelector('h1').textContent, 'Catalogue');
  await click('Back to garden');
  assert.equal(document.querySelector('dialog'), null);
  assert.equal(document.querySelector('[data-testid="garden"]'), editor);
  assert.equal(document.getElementById('draft-value').textContent, '1');
  assert.equal(globalThis.__page.mounts, 1);
});

test('mixture editing validates total weight, preserves failed edits and saves components together', async () => {
  await open(CataloguePage, { userId: 'admin', onBack: () => {} });
  await change('catalogue-section', 'seed_mixtures');
  assert.match(document.body.textContent, /Cover mix/);
  await click('Edit');
  await change('mixture-percentage-0', '60');
  await click('Save entry');
  assert.match(document.body.textContent, /must total 100%/);
  assert.equal(globalThis.__page.writes.length, 0);
  await click('Add component');
  await change('mixture-crop-1', 'crop');
  await change('mixture-percentage-1', '40');
  globalThis.__page.saveError = true;
  await click('Save entry');
  assert.match(document.body.textContent, /changed/);
  assert.equal(document.getElementById('mixture-percentage-0').value, '60');
  globalThis.__page.saveError = false;
  await click('Save entry');
  const saved = globalThis.__page.writes.at(-1);
  assert.equal(saved.table, 'seed_mixtures');
  assert.equal(saved.current.version, 3);
  assert.deepEqual(saved.details.components, [
    { plantTypeId: 'crop', cultivarId: 'cultivar', percentage: 60 },
    { plantTypeId: 'crop', cultivarId: null, percentage: 40 },
  ]);
});

test('all fields edit directly and one Save submits the complete crop draft; failures preserve it', async () => {
  const data = fixture();
  await open(CataloguePage, { userId: 'admin', onBack: () => {} }, data);
  await change('catalogue-section', 'plants');
  await click(globalThis.__page.catalogue.isAdmin ? 'Edit' : 'View');
  assert.equal(document.querySelectorAll('form').length, 1);
  assert.equal(document.querySelectorAll('button[type="submit"]').length, 1);
  assert.equal(button('Save').disabled, true);
  assert.equal(button('Edit'), undefined);
  assert.equal(button('Edit details'), undefined);
  assert.equal(document.querySelectorAll('h4').length, 6);
  await change('details-name', 'Better melon');
  await change('care-monthly_feed', 'false');
  await change('depth-seed-depth_cm', '3');
  await change('depth-seed-notes', 'Shallow sowing');
  await change('companion_rules-companion-add', 'plant:crop');
  data.saveError = true;
  await click('Save');
  assert.match(document.body.textContent, /changed/);
  assert.equal(document.getElementById('details-name').value, 'Better melon');
  assert.equal(document.getElementById('depth-seed-depth_cm').value, '3');

  assert.equal(data.writes.length, 0);
  data.saveError = false;
  await click('Save');
  assert.equal(data.writes.length, 1);
  const saved = data.writes[0];
  assert.equal(saved.table, 'crop_editor');
  assert.equal(saved.details.name, 'Better melon');
  assert.equal(saved.changes.find((row) => row.table === 'plant_guidance').details.monthly_feed, false);
  assert.equal(saved.changes.find((row) => row.table === 'plant_depths').details.depth_cm, 3);
  assert.equal(saved.changes.find((row) => row.table === 'companion_rules').details.plant_type_a_id, 'crop');
  assert.equal(button('Save').disabled, true);
  assert.match(document.body.textContent, /All changes saved/);
});

test('cultivar edits preserve inheritance and save care, depths, rotation and calendar overrides together', async () => {
  const data = fixture();
  await open(CataloguePage, { userId: 'admin', onBack: () => {} }, data);
  await change('catalogue-section', 'plant_cultivars');
  await click('Edit');
  assert.equal(document.getElementById('care-sun_requirement').value, '');
  assert.equal(document.getElementById('details-notes').placeholder, '');
  assert.equal(document.getElementById('depth-seed-depth_cm').getAttribute('aria-label'), 'Seed Depth (cm)');
  assert.match(document.getElementById('care-sun_requirement').textContent, /Use crop default: Full sun/);
  assert.equal(document.getElementById('depth-seed-depth_cm').placeholder, 'Inherited: 2');
  await change('care-monthly_feed', 'false');
  await change('depth-seed-depth_cm', '4');
  await change('rotation_rules-favourable_after-add', 'plant:crop');
  assert.match(document.getElementById('crop-rotation-heading').closest('section').textContent, /Unsaved override/);
  await change('calendar-entry-window-0-start_month', '5');
  await click('Save');
  assert.equal(data.writes.length, 1);
  const saved = data.writes[0];
  assert.equal(saved.cultivarId, 'cultivar');
  assert.deepEqual(
    saved.changes.map((row) => row.table),
    ['plant_guidance', 'plant_depths', 'rotation_rules', 'plant_calendar_entries'],
  );
  assert.equal(saved.changes[0].details.sun_requirement, null);
  assert.equal(saved.changes[0].details.monthly_feed, false);
  assert.equal(saved.changes[1].id, null);
  assert.equal(saved.changes[1].details.cultivar_id, 'cultivar');
  assert.equal(saved.changes[2].details.current_cultivar_id, 'cultivar');
  assert.equal(saved.changes[2].details.current_family_id, null);
  assert.deepEqual(saved.changes[3].windows, [{ start_month: 5, end_month: 6 }]);
  assert.equal(saved.changes[3].id, null);
});

test('readers see the whole page without editing or saving controls', async () => {
  await open(CataloguePage, { userId: 'reader', onBack: () => {} }, fixture(false));
  await change('catalogue-section', 'plants');
  await click(globalThis.__page.catalogue.isAdmin ? 'Edit' : 'View');
  assert.equal(document.querySelectorAll('h4').length, 6);
  assert.equal(button('Save'), undefined);
  assert.equal(button('Add companion'), undefined);
  assert.ok([...document.querySelectorAll('form input,form select,form textarea')].every((field) => field.disabled));
});

test('discard restores the entire draft and pending saves block duplicate requests and navigation', async () => {
  const data = fixture();
  await open(CataloguePage, { userId: 'admin', onBack: () => {} }, data);
  await change('catalogue-section', 'plants');
  await click('Edit');
  await change('details-name', 'Discard me');
  await change('companion_rules-companion-add', 'plant:crop');
  await click('Discard changes');
  assert.equal(document.getElementById('details-name').value, 'Watermelon');
  assert.equal(button('Save').disabled, true);
  await change('details-name', 'Keep me');
  let release;
  data.saveWait = new Promise((resolve) => {
    release = resolve;
  });
  await click('Save');
  assert.equal(button('Save').disabled, true);
  assert.equal(document.getElementById('details-name').disabled, true);
  assert.equal(button('Discard changes').disabled, true);
  await click('Save');
  await act(async () => release());
  assert.equal(data.writes.length, 1);
  assert.equal(data.writes[0].details.name, 'Keep me');
});

test('relationships use four plant lists without entry forms or notes; moving and undoing links preserves one Save', async () => {
  const data = fixture();
  data.catalogue.rules = [
    {
      id: 'pair',
      version: 4,
      first: { kind: 'plant', id: 'crop' },
      second: { kind: 'family', id: 'family' },
      relationship: 'companion',
      notes: 'Existing explanation retained in storage',
    },
  ];
  await open(CataloguePage, { userId: 'admin', onBack: () => {} }, data);
  await change('catalogue-section', 'plants');
  await click(globalThis.__page.catalogue.isAdmin ? 'Edit' : 'View');
  const companions = document.getElementById('crop-companions-heading').closest('section');
  const rotations = document.getElementById('crop-rotation-heading').closest('section');
  assert.deepEqual(
    [...companions.querySelectorAll('h5 span:first-child')].map((el) => el.textContent),
    ['Suggestions', 'Caution'],
  );
  assert.deepEqual(
    [...rotations.querySelectorAll('h5 span:first-child')].map((el) => el.textContent),
    ['Favourable after', 'Avoid after'],
  );
  assert.equal(companions.querySelector('textarea'), null);
  assert.equal(rotations.querySelector('textarea'), null);
  assert.doesNotMatch(companions.textContent, /Existing explanation/);
  assert.equal(companions.querySelector('[id$="-relationship"]'), null);
  const clickLabel = async (label) => {
    const target = [...document.querySelectorAll('button')].find((el) => el.getAttribute('aria-label') === label);
    assert.ok(target, label);
    await act(async () => target.click());
  };
  await clickLabel('Remove Cucurbitaceae · Family');
  assert.match(companions.textContent, /Undo/);
  await clickLabel('Restore Cucurbitaceae · Family');
  assert.equal(button('Save').disabled, true);
  await change('companion_rules-companion-add', 'cultivar:cultivar');
  assert.equal(
    [...document.getElementById('companion_rules-companion-add').options].some(
      (option) => option.value === 'cultivar:cultivar',
    ),
    false,
  );
  await change('companion_rules-caution-add', 'cultivar:cultivar');
  assert.equal(companions.querySelectorAll('li').length, 2);
  assert.match(document.getElementById('companion_rules-caution-heading').parentElement.textContent, /Crimson Sweet/);
  await change('rotation_rules-favourable_after-add', 'plant:crop');
  assert.match(rotations.textContent, /Unsaved override/);
  await clickLabel('Remove Watermelon');
  assert.match(document.getElementById('rotation_rules-avoid_after-heading').parentElement.textContent, /Inherited/);
  await click('Save');
  assert.equal(data.writes.length, 1);
  assert.equal(data.writes[0].changes.length, 1);
  assert.equal(data.writes[0].changes[0].details.relationship, 'caution');
  assert.equal(data.writes[0].changes[0].details.notes, '');
  assert.equal(data.writes[0].changes[0].details.cultivar_a_id, 'cultivar');
});

test('monthly calendar searches and filters crops, handles winter windows and shows cultivar overrides', async () => {
  const data = fixture();
  data.references.plant_calendar_entries.push(
    {
      ...data.references.plant_calendar_entries[0],
      id: 'winter',
      activity: 'harvest',
      planting_method: 'plant',
      notes: 'Nov-Feb',
    },
    {
      ...data.references.plant_calendar_entries[0],
      id: 'seedbed',
      activity: 'seedbed_sowing',
      notes: 'Sow under cover.',
    },
    { ...data.references.plant_calendar_entries[0], id: 'override', cultivar_id: 'cultivar' },
  );
  data.references.calendar_windows.push(
    { id: 'winter-window', calendar_entry_id: 'winter', start_month: 11, end_month: 2 },
    { id: 'seedbed-window', calendar_entry_id: 'seedbed', start_month: 4, end_month: 4 },
    { id: 'override-window', calendar_entry_id: 'override', start_month: 2, end_month: 3 },
  );
  await open(
    GrowingCalendar,
    {
      userId: 'admin',
      garden: {
        name: 'Kitchen',
        beds: [],
        dimensions: { widthCm: 100, lengthCm: 100 },
        location: { countryCode: 'IT', regionCode: 'IT-25', displayName: 'Lombardia' },
      },
    },
    data,
  );
  await change('growing-month', '4');
  assert.ok(button('Watermelon'));
  assert.equal(button('Watermelon · Crimson Sweet'), undefined);
  assert.equal(document.querySelector('#growing-activity option[value="seedbed_sowing"]'), null);
  assert.doesNotMatch(document.body.textContent, /Sow under cover/);
  await change('growing-month', '2');
  assert.ok(button('Watermelon · Crimson Sweet'));
  assert.match(document.body.textContent, /Variety override/);
  await change('growing-activity', 'harvest');
  assert.match(document.body.textContent, /Nov–Feb/);
  await change('growing-search', 'unknown');
  assert.match(document.body.textContent, /No matching activities/);
  await change('growing-search', '');
  await click('Annual view');
  assert.ok(document.querySelector('[role="img"]'));
  const checkbox = document.querySelector('input[type="checkbox"]');
  await act(async () => checkbox.click());
  assert.match(document.body.textContent, /0 crops and varieties/);
});

test('calendar load failures allow retry and missing regional coverage remains explicit', async () => {
  const data = fixture();
  data.referenceError = true;
  await open(
    GrowingCalendar,
    { userId: 'admin', location: { countryCode: 'IT', regionCode: 'missing', displayName: 'Unknown region' } },
    data,
  );
  assert.ok(document.querySelector('[role="alert"]'));
  data.referenceError = false;
  await click('Try again');
  assert.ok(document.querySelector('#growing-activity option[value="seedbed_sowing"]'));
  assert.match(document.body.textContent, /No calendar covers this garden/);
  assert.match(document.body.textContent, /not specific to your garden/);
  await click('Annual view');
  await click('Watermelon');
  assert.ok(document.getElementById('crop-calendar-heading'));
  assert.equal(document.getElementById('calendar-entry-window-0-start_month').tagName, 'SELECT');
});

test('family form Back uses the same Save, Discard and Stay protection', async () => {
  await open(CataloguePage, { userId: 'admin', onBack: () => {} });
  await change('catalogue-section', 'families');
  await click('Edit');
  await change('catalogue-entry-name', 'Changed family');
  await click('Back to catalogue');
  await click('Stay');
  assert.equal(document.getElementById('catalogue-entry-name').value, 'Changed family');
  await click('Back to catalogue');
  await click('Save and leave');
  assert.equal(globalThis.__page.writes.at(-1).details.name, 'Changed family');
  assert.equal(document.querySelector('form'), null);
});

test('catalogue starts at Families, uses compact lists and retains saved family identity', async () => {
  await open(CataloguePage, { userId: 'admin', onBack() {} });
  assert.deepEqual(
    [...document.querySelectorAll('[aria-label="Catalogue sections"] button')].map((item) => item.textContent),
    ['Families', 'Crops', 'Cultivars', 'Seed mixtures'],
  );
  assert.equal(
    document.querySelector('[aria-label="Catalogue sections"] [aria-current="page"]').textContent,
    'Families',
  );
  assert.doesNotMatch(document.body.textContent, /Between plants:/);
  await click('Add family');
  await change('catalogue-entry-name', 'New family');
  await click('Save entry');
  const form = document.querySelector('form');
  assert.ok(form);
  await change('catalogue-entry-name', 'Updated family');
  await click('Save entry');
  assert.equal(document.querySelector('form'), form);
  const write = globalThis.__page.writes.at(-1);
  assert.equal(write.current.id, 'new');
  assert.equal(write.current.version, 1);
  await click('Back to catalogue');
  assert.equal(button('Stay'), undefined);
  assert.match(document.body.textContent, /Updated family/);
});

test('crop saves preserve the mounted form, scroll and current revisions across repeated saves', async () => {
  const data = fixture();
  data.afterCropSave = (draft) => {
    const crop = data.references.plant_types[0];
    crop.name = draft.details.name;
    crop.version++;
  };
  await open(CataloguePage, { userId: 'admin', onBack() {} }, data);
  await change('catalogue-section', 'plants');
  await click('Edit');
  const form = document.querySelector('form'),
    field = document.getElementById('details-name');
  const scroller = document.querySelector('[data-page-scroll]');
  scroller.scrollTop = 420;
  await change('details-name', 'First save');
  await click('Save');
  assert.equal(document.querySelector('form'), form);
  assert.equal(document.getElementById('details-name'), field);
  assert.equal(scroller.scrollTop, 420);
  assert.equal(field.value, 'First save');
  await change('details-name', 'Second save');
  await click('Save');
  assert.equal(data.writes[1].version, 2);
  assert.equal(data.writes[1].cropVersion, 2);
  assert.equal(button('Save').disabled, true);
});

test('committed crop refresh failures keep the draft and retry only the read', async () => {
  const data = fixture();
  data.afterCropSave = () => {
    data.referenceError = true;
  };
  await open(CataloguePage, { userId: 'admin', onBack() {} }, data);
  await change('catalogue-section', 'plants');
  await click('Edit');
  await change('details-name', 'Saved draft');
  await click('Save');
  assert.match(document.body.textContent, /Saved successfully, but refresh failed/);
  assert.equal(document.getElementById('details-name').value, 'Saved draft');
  assert.equal(button('Save').disabled, true);
  assert.equal(data.writes.length, 1);
  data.referenceError = false;
  await click('Refresh saved entry');
  assert.equal(data.writes.length, 1);
  assert.equal(button('Save').disabled, true);
});

test('seed mixtures remain open with fresh revisions and refresh retries do not duplicate writes', async () => {
  const data = fixture();
  await open(CataloguePage, { userId: 'admin', onBack() {} }, data);
  await change('catalogue-section', 'seed_mixtures');
  await click('Edit');
  await change('mixture-name', 'Saved mix');
  await click('Save entry');
  assert.equal(document.getElementById('mixture-name').value, 'Saved mix');
  data.afterMixtureSave = () => {
    data.mixtureLoadError = true;
  };
  await change('mixture-notes', 'Second save');
  await click('Save entry');
  assert.equal(data.writes.at(-1).current.version, 4);
  assert.match(document.body.textContent, /Saved successfully, but refresh failed/);
  assert.equal(button('Save entry').disabled, true);
  data.mixtureLoadError = false;
  await click('Refresh saved entry');
  assert.equal(data.writes.length, 2);
  assert.equal(document.getElementById('mixture-notes').value, 'Second save');
});

test('configuration saves remain open and use the returned revision', async () => {
  await open(CataloguePage, { userId: 'admin', onBack() {} });
  await change('catalogue-section', 'mulch_categories');
  await click('Edit');
  await change('reference-name', 'Organic mulch');
  await click('Save entry');
  const form = document.querySelector('form');
  await change('reference-name', 'Organic materials');
  await click('Save entry');
  assert.equal(document.querySelector('form'), form);
  assert.equal(globalThis.__page.writes.at(-1).current.version, 2);
  await click('Back to catalogue');
  assert.equal(button('Stay'), undefined);
});

test('read-only family, mixture and mulch details preserve access without save actions', async () => {
  await open(CataloguePage, { userId: 'reader', onBack() {} }, fixture(false));
  for (const section of ['families', 'seed_mixtures', 'materials']) {
    await change('catalogue-section', section);
    await click('View');
    assert.ok(document.querySelector('form'));
    assert.equal(document.querySelector('button[type="submit"]'), null);
    assert.ok([...document.querySelectorAll('form input, form select')].every((field) => field.matches(':disabled')));
    await click('Back to catalogue');
  }
  assert.equal(globalThis.__page.writes.length, 0);
});

function navigationFixture(admin = true) {
  const data = fixture(admin);
  const family = { ...data.catalogue.families[0], id: 'family-other', name: 'Solanaceae' };
  const melon = { ...data.catalogue.plants[0], id: 'melon', name: 'Melon' };
  const tomato = { ...data.catalogue.plants[0], id: 'tomato', familyId: family.id, name: 'Tomato' };
  data.catalogue.families.push(family);
  data.catalogue.plants.push(melon, tomato);
  data.references.plant_families.push({ ...family, plant_spacing_cm: 40, row_spacing_cm: 60 });
  for (const crop of [melon, tomato])
    data.references.plant_types.push({
      ...data.references.plant_types[0],
      id: crop.id,
      name: crop.name,
      family_id: crop.familyId,
    });
  const cultivar = { ...data.catalogue.cultivars[0], id: 'sugar-baby', name: 'Sugar Baby' };
  data.catalogue.cultivars.push(cultivar);
  data.references.plant_cultivars.push({ ...data.references.plant_cultivars[0], id: cultivar.id, name: cultivar.name });
  return data;
}

test('linked family, crop and cultivar details work for readers and return to the original list', async () => {
  await open(CataloguePage, { userId: 'reader', onBack() {} }, navigationFixture(false));
  await click('View Cucurbitaceae');
  assert.ok(button('Open crop Watermelon'));
  assert.ok(button('Open crop Melon'));
  assert.equal(button('Open crop Tomato'), undefined);
  await click('Open crop Watermelon');
  assert.equal(document.getElementById('details-name').value, 'Watermelon');
  assert.ok(button('Open family Cucurbitaceae'));
  assert.ok(button('Open cultivar Crimson Sweet'));
  await click('Open cultivar Crimson Sweet');
  assert.equal(document.getElementById('details-name').value, 'Crimson Sweet');
  assert.ok(button('Open crop Watermelon'));
  assert.ok(button('Open family Cucurbitaceae'));
  await click('Next');
  assert.equal(document.getElementById('details-name').value, 'Sugar Baby');
  assert.equal(button('Next').disabled, true);
  await click('Open crop Watermelon');
  await click('Open family Cucurbitaceae');
  assert.equal(document.getElementById('catalogue-entry-name').value, 'Cucurbitaceae');
  assert.equal(document.querySelector('button[type="submit"]'), null);
  await click('Back to catalogue');
  assert.equal(button('Stay'), undefined);
  assert.ok(button('View Cucurbitaceae'));
  assert.equal(globalThis.__page.writes.length, 0);
});

test('Previous and Next follow the filtered crop sequence and restore list search, scroll and focus', async () => {
  await open(CataloguePage, { userId: 'admin', onBack() {} }, navigationFixture());
  await change('catalogue-section', 'plants');
  await change('catalogue-search', 'melon');
  const scroller = document.querySelector('[data-page-scroll]');
  scroller.scrollTop = 315;
  button('Edit Melon').focus();
  await click('Edit Melon');
  assert.equal(button('Previous').disabled, true);
  assert.equal(button('Next').disabled, false);
  await click('Next');
  assert.equal(document.getElementById('details-name').value, 'Watermelon');
  assert.equal(button('Next').disabled, true);
  await click('Previous');
  assert.equal(document.getElementById('details-name').value, 'Melon');
  await click('Back to catalogue');
  assert.equal(document.getElementById('catalogue-search').value, 'melon');
  assert.equal(scroller.scrollTop, 315);
  assert.ok(document.activeElement === button('Edit Melon'), 'focus returns to the originating crop action');
  assert.equal(button('Edit Tomato'), undefined);
});

test('translated catalogue order and detail navigation use the displayed names', async () => {
  const data = navigationFixture(false);
  const translations = {
    entries: [],
    isAdmin: false,
    translations: [
      {
        entity: 'plant_types',
        entry_id: 'crop',
        locale: 'it',
        source_version: 1,
        version: 1,
        fields: { name: 'Anguria' },
      },
      {
        entity: 'plant_types',
        entry_id: 'melon',
        locale: 'it',
        source_version: 1,
        version: 1,
        fields: { name: 'Zucchetta' },
      },
    ],
  };
  function LocalizedCatalogue({ locale }) {
    return createElement(
      I18nProvider,
      { locale },
      createElement(
        CatalogueTranslationsProvider,
        { userId: 'reader', initial: translations },
        createElement(CataloguePage, { userId: 'reader', onBack() {} }),
      ),
    );
  }
  await open(LocalizedCatalogue, { locale: 'en' }, data);
  await change('catalogue-section', 'plants');
  const order = () =>
    [...document.querySelectorAll('[data-detail-entry]')]
      .filter((item) => !item.closest('[hidden]'))
      .map((item) => item.dataset.detailEntry);
  assert.deepEqual(order(), ['melon', 'tomato', 'crop']);
  await act(async () => root.render(createElement(LocalizedCatalogue, { locale: 'it' })));
  assert.deepEqual(order(), ['crop', 'tomato', 'melon']);
  await act(async () => document.querySelector('[data-detail-entry="crop"]').click());
  assert.equal(document.getElementById('details-name').value, 'Anguria');
  await click('Successiva');
  assert.equal(document.getElementById('details-name').value, 'Tomato');
  await click('Successiva');
  assert.equal(document.getElementById('details-name').value, 'Zucchetta');
});

test('detail navigation guards dirty forms and saves or discards before changing entries', async () => {
  const data = navigationFixture();
  await open(CataloguePage, { userId: 'admin', onBack() {} }, data);
  await click('Edit Cucurbitaceae');
  await change('catalogue-entry-name', 'Updated family');
  await click('Next');
  await click('Stay');
  assert.equal(document.getElementById('catalogue-entry-name').value, 'Updated family');
  await click('Next');
  await click('Save and leave');
  assert.equal(data.writes.at(-1).details.name, 'Updated family');
  assert.equal(document.getElementById('catalogue-entry-name').value, 'Solanaceae');
  await click('Previous');
  assert.equal(document.getElementById('catalogue-entry-name').value, 'Updated family');
  await click('Open crop Watermelon');
  await change('details-name', 'Unsaved crop');
  await click('Open cultivar Crimson Sweet');
  await click('Stay');
  assert.equal(document.getElementById('details-name').value, 'Unsaved crop');
  data.saveError = true;
  await click('Open family Updated family');
  await click('Save and leave');
  assert.equal(document.getElementById('details-name').value, 'Unsaved crop');
  await click('Stay');
  data.saveError = false;
  await click('Open cultivar Crimson Sweet');
  await click('Discard and leave');
  assert.equal(document.getElementById('details-name').value, 'Crimson Sweet');
  assert.equal(button('Save').disabled, true);
});

test('cultivar list search determines its sibling sequence and parent links preserve the origin', async () => {
  await open(CataloguePage, { userId: 'reader', onBack() {} }, navigationFixture(false));
  await change('catalogue-section', 'plant_cultivars');
  await change('reference-search', 'Sugar');
  await click('View');
  assert.equal(button('Previous').disabled, true);
  assert.equal(button('Next').disabled, true);
  await click('Open crop Watermelon');
  assert.equal(document.getElementById('details-name').value, 'Watermelon');
  await click('Back to catalogue');
  assert.equal(document.getElementById('reference-search').value, 'Sugar');
  assert.match(document.body.textContent, /Sugar Baby/);
});

test('empty relationships and single-entry lists show clear boundaries', async () => {
  const data = fixture(false);
  data.catalogue.cultivars = [];
  data.references.plant_cultivars = [];
  await open(CataloguePage, { userId: 'reader', onBack() {} }, data);
  await click('View');
  assert.equal(button('Previous').disabled, true);
  assert.equal(button('Next').disabled, true);
  await click('Open crop Watermelon');
  assert.match(document.body.textContent, /No cultivars of this crop yet/);
  assert.equal(button('Previous').disabled, true);
  assert.equal(button('Next').disabled, true);
});

function mulchNavigationFixture(admin = true) {
  const data = fixture(admin);
  data.mulch.categories.push(
    { id: 'synthetic', code: 'synthetic', name: 'Synthetic mulch', version: 1 },
    { id: 'living', code: 'living', name: 'Living mulch', version: 1 },
  );
  data.mulch.types.push(
    { id: 'hay', name: 'Hay', notes: '', version: 2, categoryId: 'category' },
    { id: 'canvas', name: 'Canvas', notes: '', version: 1, categoryId: 'synthetic' },
    {
      id: 'living:crop:basil',
      name: 'Basil',
      notes: '',
      version: 1,
      categoryId: 'living',
      categoryCode: 'living',
      plantTypeId: 'crop',
      available: true,
    },
  );
  return data;
}

test('mulch detail navigation follows the filtered category and restores search, scroll and focus', async () => {
  const data = mulchNavigationFixture();
  await open(CataloguePage, { userId: 'admin', onBack() {} }, data);
  await change('catalogue-section', 'materials');
  await change('mulch-catalogue-search', 'a');
  const scroller = document.querySelector('[data-page-scroll]');
  scroller.scrollTop = 260;
  button('Edit Hay').focus();
  await click('Edit Hay');
  assert.equal(button('Previous').disabled, true);
  assert.equal(button('Next').disabled, false);
  await change('mulch-type-notes', 'Saved before navigation');
  await click('Next');
  await click('Stay');
  assert.equal(document.getElementById('mulch-type-notes').value, 'Saved before navigation');
  data.saveError = true;
  await click('Next');
  await click('Save and leave');
  assert.equal(document.getElementById('mulch-type-name').value, 'Hay');
  await click('Stay');
  data.saveError = false;
  await click('Next');
  await click('Save and leave');
  assert.equal(document.getElementById('mulch-type-name').value, 'Straw');
  assert.equal(button('Next').disabled, true);
  await click('Previous');
  assert.equal(document.getElementById('mulch-type-notes').value, 'Saved before navigation');
  await click('Back to catalogue');
  assert.equal(document.getElementById('mulch-catalogue-search').value, 'a');
  assert.equal(scroller.scrollTop, 260);
  assert.ok(document.activeElement === button('Edit Hay'), 'focus returns to the material action');
  assert.equal(data.writes.at(-1).current.id, 'hay');
  assert.equal(document.querySelector('section[aria-label="Living mulch"] button[aria-label^="Remove"]'), null);
  assert.equal(document.querySelector('section[aria-label="Living mulch"] button[aria-label^="Edit"]'), null);
});

test('read-only mulch details share plant navigation without editing or living-material management actions', async () => {
  const data = mulchNavigationFixture(false);
  await open(CataloguePage, { userId: 'reader', onBack() {} }, data);
  await change('catalogue-section', 'materials');
  await click('View Hay');
  await click('Next');
  assert.equal(document.getElementById('mulch-type-name').value, 'Straw');
  assert.equal(document.querySelector('button[type="submit"]'), null);
  await click('Back to catalogue');
  assert.equal(document.querySelector('section[aria-label="Living mulch"] button[aria-label^="Remove"]'), null);
  assert.equal(document.querySelector('section[aria-label="Living mulch"] button[aria-label^="Edit"]'), null);
  assert.equal(data.writes.length, 0);
});

test('mulch sibling controls are disabled during save and Discard navigation resets the form', async () => {
  const data = mulchNavigationFixture();
  await open(CataloguePage, { userId: 'admin', onBack() {} }, data);
  await change('catalogue-section', 'materials');
  await click('Edit Hay');
  await change('mulch-type-name', 'Unsaved name');
  await click('Next');
  await click('Discard and leave');
  assert.equal(document.getElementById('mulch-type-name').value, 'Straw');
  await change('mulch-type-notes', 'Pending note');
  let release;
  data.saveWait = new Promise((resolve) => {
    release = resolve;
  });
  await click('Save mulch type');
  assert.equal(button('Previous').matches(':disabled'), true);
  await act(async () => release());
  await click('Previous');
  assert.equal(document.getElementById('mulch-type-name').value, 'Hay');
});

test('families offer confirmed removal beside Edit and preserve entries on dependency failures', async () => {
  const data = fixture();
  data.catalogue.families.push({ ...data.catalogue.families[0], id: 'unused', name: 'Unused family' });
  await open(CataloguePage, { userId: 'admin', onBack() {} }, data);
  await click('Remove Unused family');
  assert.match(document.querySelector('dialog').textContent, /Unused family/);
  await click('Cancel');
  assert.equal(data.removals, undefined);
  data.removalError = true;
  data.removalErrorKey = 'catalogue.familyInUse';
  await click('Remove Cucurbitaceae');
  await click('Remove from catalogue');
  assert.match(document.querySelector('dialog').textContent, /used by crops or relationship rules/);
  assert.ok(button('Edit Cucurbitaceae'));
  await click('Cancel');
  data.removalError = false;
  await click('Remove Unused family');
  await click('Remove from catalogue');
  assert.equal(button('Edit Unused family'), undefined);
  assert.ok(button('Edit Cucurbitaceae'));
  assert.equal(data.removals.at(-1).kind, 'plant_family');
  assert.equal(data.removals.at(-1).current.id, 'unused');
});

test('crops explain guidance cleanup and keep their Remove action after a failed request', async () => {
  const data = fixture();
  data.catalogue.cultivars = [];
  data.references.plant_cultivars = [];
  await open(CataloguePage, { userId: 'admin', onBack() {} }, data);
  await change('catalogue-section', 'plants');
  await click('Remove Watermelon');
  assert.match(document.querySelector('dialog').textContent, /care, planting depths, companion rules/);
  data.removalError = true;
  data.removalErrorKey = 'catalogue.cropInUse';
  await click('Remove from catalogue');
  assert.ok(button('Edit Watermelon'));
  assert.match(document.querySelector('dialog').textContent, /used by cultivars, seed mixtures or living mulch/);
  data.removalError = false;
  await click('Remove from catalogue');
  assert.equal(button('Edit Watermelon'), undefined);
  assert.equal(data.removals.at(-1).kind, 'plant_type');
  assert.equal(data.removals.at(-1).current.version, 1);
});

test('seed mixtures and mulch categories have confirmed removal with pending-request protection', async () => {
  const data = fixture();
  data.mulch.types = [];
  await open(CataloguePage, { userId: 'admin', onBack() {} }, data);
  await change('catalogue-section', 'seed_mixtures');
  await click('Remove Cover mix');
  let release;
  data.removalWait = new Promise((resolve) => {
    release = resolve;
  });
  await click('Remove from catalogue');
  assert.equal(button('Removing…').disabled, true);
  assert.equal(button('Cancel').disabled, true);
  await act(async () => release());
  assert.equal(button('Remove Cover mix'), undefined);
  assert.equal(data.removals.at(-1).kind, 'seed_mixture');
  await change('catalogue-section', 'mulch_categories');
  await click('Remove Organic');
  data.removalError = true;
  data.removalErrorKey = 'catalogue.categoryInUse';
  await click('Remove from catalogue');
  assert.match(document.querySelector('dialog').textContent, /used by materials or enabled living-mulch plants/);
  data.removalError = false;
  await click('Remove from catalogue');
  assert.equal(button('Remove Organic'), undefined);
  assert.equal(data.removals.at(-1).kind, 'mulch_category');
});

test('readers have no Remove actions in any plant section or mulch category configuration', async () => {
  await open(CataloguePage, { userId: 'reader', onBack() {} }, fixture(false));
  for (const section of ['families', 'plants', 'plant_cultivars', 'seed_mixtures', 'materials']) {
    await change('catalogue-section', section);
    assert.equal(button('Remove'), undefined);
  }
  assert.equal(button('Configure mulch categories'), undefined);
});

function livingLinkFixture(admin = true) {
  const data = fixture(admin);
  const crop = data.catalogue.plants[0],
    cultivar = data.catalogue.cultivars[0];
  crop.livingMulchEnabled = true;
  data.references.plant_types[0].living_mulch_enabled = true;
  data.mulch.plants = data.catalogue;
  data.mulch.categories.push({ id: 'living', name: 'Living mulch', code: 'living', version: 1 });
  data.mulch.types.push(
    {
      id: `living:crop:${crop.id}`,
      name: crop.name,
      notes: '',
      version: 1,
      categoryId: 'living',
      categoryCode: 'living',
      plantTypeId: crop.id,
      available: true,
    },
    {
      id: `living:cultivar:${cultivar.id}`,
      name: `${crop.name} · ${cultivar.name}`,
      notes: '',
      version: 1,
      categoryId: 'living',
      categoryCode: 'living',
      plantTypeId: crop.id,
      cultivarId: cultivar.id,
      available: true,
    },
  );
  return data;
}

test('living mulch opens the matching crop and cultivar with read-only access and restores list context', async () => {
  const data = livingLinkFixture(false);
  await open(CataloguePage, { userId: 'reader', onBack() {} }, data);
  await change('catalogue-section', 'materials');
  await change('mulch-catalogue-search', 'Watermelon');
  const scroller = document.querySelector('[data-page-scroll]');
  scroller.scrollTop = 240;
  button('Open crop Watermelon').focus();
  await click('Open crop Watermelon');
  assert.equal(document.getElementById('details-name').value, 'Watermelon');
  assert.equal(button('Save'), undefined);
  assert.ok(
    [...document.querySelectorAll('form input, form select, form textarea')].every((field) =>
      field.matches(':disabled'),
    ),
  );
  await click('Next');
  assert.equal(document.getElementById('details-name').value, 'Crimson Sweet');
  await click('Back to catalogue');
  assert.equal(document.getElementById('mulch-catalogue-search').value, 'Watermelon');
  assert.equal(scroller.scrollTop, 240);
  assert.ok(document.activeElement === button('Open crop Watermelon'));
  await click('Open cultivar Watermelon · Crimson Sweet');
  assert.equal(document.getElementById('details-name').value, 'Crimson Sweet');
  await click('Back to catalogue');
  const living = document.querySelector('section[aria-label="Living mulch"]');
  assert.equal(
    [...living.querySelectorAll('button')].filter((item) => ['Edit', 'Remove'].includes(item.textContent.trim()))
      .length,
    0,
  );
  assert.equal(data.writes.length, 0);
});

test('living plant navigation guards edits and refreshes the mulch list after disabling eligibility', async () => {
  const data = livingLinkFixture();
  data.afterCropSave = (draft) => {
    const enabled = draft.details.living_mulch_enabled === 'true';
    data.catalogue.plants[0].livingMulchEnabled = enabled;
    data.references.plant_types[0].living_mulch_enabled = enabled;
    if (!enabled) data.mulch.types = data.mulch.types.filter((item) => item.categoryCode !== 'living');
  };
  await open(CataloguePage, { userId: 'admin', onBack() {} }, data);
  await change('catalogue-section', 'materials');
  await change('mulch-catalogue-search', 'Watermelon');
  button('Open crop Watermelon').focus();
  await click('Open crop Watermelon');
  await change('details-name', 'Unsaved name');
  await click('Back to catalogue');
  await click('Stay');
  assert.equal(document.getElementById('details-name').value, 'Unsaved name');
  await click('Discard changes');
  await change('details-living_mulch_enabled', 'false');
  data.saveError = true;
  await click('Save');
  assert.equal(document.getElementById('details-living_mulch_enabled').value, 'false');
  data.saveError = false;
  await click('Save');
  await click('Back to catalogue');
  assert.equal(document.getElementById('mulch-catalogue-search').value, 'Watermelon');
  assert.equal(button('Open crop Watermelon'), undefined);
  assert.match(document.body.textContent, /No matching living mulch plants/);
  assert.ok(
    document.activeElement === document.getElementById('mulch-catalogue-search'),
    'removed entries return focus to the search field',
  );
  assert.equal(data.writes.at(-1).table, 'crop_editor');
  assert.equal(data.writes.at(-1).details.living_mulch_enabled, false);
});

for (const admin of [true, false])
  test(`catalogue sections share consistent ${admin ? 'administrator' : 'reader'} descriptions`, async () => {
    await open(CataloguePage, { userId: admin ? 'admin' : 'reader', onBack() {} }, fixture(admin));
    const expected = admin
      ? 'Shared across all gardens. You can add, edit and remove entries.'
      : 'Shared across all gardens. Catalogue administrators manage these entries.';
    const sections = [
      'families',
      'plants',
      'plant_cultivars',
      'seed_mixtures',
      'materials',
      ...(admin ? ['mulch_categories'] : []),
    ];
    for (const section of sections) {
      await change('catalogue-section', section);
      const messages = [...document.querySelectorAll('p')].filter(
        (item) => !item.closest('[hidden]') && item.textContent.startsWith('Shared across all gardens.'),
      );
      assert.deepEqual(
        messages.map((item) => item.textContent),
        [expected],
        section,
      );
      assert.doesNotMatch(document.body.textContent, /An app-wide|You are a catalogue administrator/);
    }
    if (admin) {
      await click('Edit');
      assert.doesNotMatch(document.querySelector('form').textContent, /Cultivars inherit crop guidance/);
    }
  });

test('catalogue detail uses one header Back action and restores the workspace destination after returning to its list', async () => {
  let returns = 0;
  await open(CataloguePage, { userId: 'admin', onBack: () => returns++ });
  const header = document.querySelector('[data-page-header]'),
    title = header.querySelector('h1');
  await click('Edit');
  const back = button('Back to catalogue');
  assert.equal(back.closest('[data-page-header]'), header);
  assert.equal(back.title, 'Back to catalogue');
  assert.equal(
    [...document.querySelectorAll('button')].filter(
      (item) => item.getAttribute('aria-label') === 'Back to catalogue' && !item.closest('[hidden]'),
    ).length,
    1,
  );
  assert.equal(header.querySelector('h1'), title);
  await click('Back to catalogue');
  assert.equal(returns, 0);
  assert.equal(button('Back to gardens').closest('[data-page-header]'), header);
  await click('Back to gardens');
  assert.equal(returns, 1);
});

test('garden creation uses the sheet header Back to return to its list without closing the picker', async () => {
  const data = withStore({
    id: 'garden',
    name: 'Kitchen',
    ownerId: 'admin',
    dimensions: { widthCm: 500, lengthCm: 500 },
    beds: [],
  });
  await open(GardensWorkspace, { user: { id: 'admin' } }, data);
  await click('Your gardens');
  await click('Create another garden');
  assert.equal(document.querySelector('dialog h2').textContent, 'Create garden');
  assert.ok(button('Back to gardens').closest('dialog [data-dialog-header]'));
  await click('Back to gardens');
  assert.equal(document.querySelector('dialog h2').textContent, 'Your gardens');
  assert.ok(document.querySelector('dialog'));
  assert.ok(button('Create another garden'));
  await click('Close');
  assert.equal(document.querySelector('dialog'), null);
});

const rotationGroup = (relationship) => document.getElementById(`rotation_rules-${relationship}-heading`).parentElement;
for (const admin of [true, false])
  for (const section of ['plants', 'plant_cultivars'])
    test(`automatic family is read-only and write-free for ${admin ? 'administrator' : 'reader'} ${section}`, async () => {
      const data = fixture(admin);
      data.references.rotation_rules = [];
      await open(CataloguePage, { userId: admin ? 'admin' : 'reader', onBack() {} }, data);
      await change('catalogue-section', section);
      await click(admin ? 'Edit' : 'View');
      const avoid = rotationGroup('avoid_after'),
        item = [...avoid.querySelectorAll('li')].find((li) => li.textContent.includes('Automatic'));
      assert.ok(item);
      assert.match(item.textContent, /Cucurbitaceae · Family/);
      assert.equal(item.querySelectorAll('button').length, 0);
      assert.equal(avoid.querySelectorAll('li').length, 1);
      if (admin) {
        assert.equal(button('Save').disabled, true);
        assert.ok(
          ![...document.getElementById('rotation_rules-avoid_after-add').options].some(
            (option) => option.value === 'family:family',
          ),
        );
        assert.ok(
          [...document.getElementById('rotation_rules-favourable_after-add').options].some(
            (option) => option.value === 'family:family',
          ),
        );
      }
      await click('Back to catalogue');
      assert.equal(document.querySelector('dialog'), null);
      assert.equal(data.writes.length, 0);
    });

test('own-family exceptions replace the fallback and removing an unsaved exception restores it without dirtying the form', async () => {
  const data = fixture();
  data.references.rotation_rules = [];
  await open(CataloguePage, { userId: 'admin', onBack() {} }, data);
  await change('catalogue-section', 'plants');
  await click('Edit');
  await change('rotation_rules-favourable_after-add', 'family:family');
  assert.match(rotationGroup('favourable_after').textContent, /Cucurbitaceae.*Exception to the automatic family rule/);
  assert.equal(rotationGroup('avoid_after').querySelectorAll('li').length, 0);
  await click('Remove Cucurbitaceae · Family');
  assert.match(rotationGroup('avoid_after').textContent, /Automatic/);
  assert.equal(button('Save').disabled, true);
  assert.equal(data.writes.length, 0);
  await change('rotation_rules-favourable_after-add', 'family:family');
  data.afterCropSave = () => {
    data.references.rotation_rules = [
      {
        id: 'exception',
        version: 1,
        current_plant_type_id: 'crop',
        previous_family_id: 'family',
        relationship: 'favourable_after',
        notes: '',
      },
    ];
  };
  await click('Save');
  assert.equal(data.writes.length, 1);
  const changes = data.writes[0].changes;
  assert.equal(changes.length, 1);
  assert.equal(changes[0].table, 'rotation_rules');
  assert.equal(changes[0].details.relationship, 'favourable_after');
  assert.equal(changes[0].details.previous_family_id, 'family');
  assert.equal(changes[0].details.current_plant_type_id, 'crop');
  assert.match(rotationGroup('favourable_after').textContent, /Exception to the automatic family rule/);
  assert.equal(button('Save').disabled, true);
});

test('existing own-family rules appear once and deleting a stored exception restores only the calculated fallback', async () => {
  const data = fixture();
  data.references.rotation_rules = [
    {
      id: 'same-family',
      version: 2,
      current_plant_type_id: 'crop',
      previous_family_id: 'family',
      relationship: 'avoid_after',
      notes: '',
    },
  ];
  await open(CataloguePage, { userId: 'admin', onBack() {} }, data);
  await change('catalogue-section', 'plants');
  await click('Edit');
  assert.equal(rotationGroup('avoid_after').querySelectorAll('li').length, 1);
  assert.equal(button('Save').disabled, true);
  await change('rotation_rules-favourable_after-add', 'family:family');
  assert.match(rotationGroup('favourable_after').textContent, /Exception to the automatic family rule/);
  await click('Remove Cucurbitaceae · Family');
  assert.match(rotationGroup('avoid_after').textContent, /Automatic/);
  data.afterCropSave = () => {
    data.references.rotation_rules = [];
  };
  await click('Save');
  assert.equal(data.writes[0].changes.length, 1);
  assert.equal(data.writes[0].changes[0].id, 'same-family');
  assert.equal(data.writes[0].changes[0].remove, true);
  assert.equal(rotationGroup('avoid_after').querySelectorAll('li').length, 1);
});

test('crop and cultivar exceptions retain inherited precedence alongside the automatic family fallback', async () => {
  const data = fixture(false);
  data.references.rotation_rules[0].relationship = 'favourable_after';
  await open(CataloguePage, { userId: 'reader', onBack() {} }, data);
  await change('catalogue-section', 'plant_cultivars');
  await click('View');
  assert.match(rotationGroup('avoid_after').textContent, /Cucurbitaceae.*Automatic/);
  assert.match(
    rotationGroup('favourable_after').textContent,
    /Watermelon.*Exception to the automatic family rule.*Inherited/,
  );
  assert.equal(data.writes.length, 0);
});

test('automatic family follows draft selection, Discard and saved family changes without generating rotation writes', async () => {
  const data = navigationFixture();
  data.references.rotation_rules = [];
  await open(CataloguePage, { userId: 'admin', onBack() {} }, data);
  await change('catalogue-section', 'plants');
  await click('Edit Watermelon');
  await change('details-family_id', 'family-other');
  assert.match(rotationGroup('avoid_after').textContent, /Solanaceae.*Automatic/);
  assert.ok(
    [...rotationGroup('avoid_after').querySelectorAll('li')].every(
      (item) => !item.textContent.includes('Cucurbitaceae'),
    ),
  );
  await click('Discard changes');
  assert.match(rotationGroup('avoid_after').textContent, /Cucurbitaceae.*Automatic/);
  assert.equal(button('Save').disabled, true);
  await change('details-family_id', '');
  assert.equal(rotationGroup('avoid_after').querySelectorAll('li').length, 0);
  await click('Discard changes');
  await change('details-family_id', 'family-other');
  data.afterCropSave = (draft) => {
    data.references.plant_types[0].family_id = draft.details.family_id;
    data.references.plant_types[0].version++;
    data.catalogue.plants[0].familyId = draft.details.family_id;
  };
  await click('Save');
  assert.deepEqual(data.writes[0].changes, []);
  assert.equal(data.writes[0].details.family_id, 'family-other');
  assert.match(rotationGroup('avoid_after').textContent, /Solanaceae.*Automatic/);
  assert.equal(button('Save').disabled, true);
  await click('Back to catalogue');
  await change('catalogue-section', 'plant_cultivars');
  await click('Edit');
  assert.match(rotationGroup('avoid_after').textContent, /Solanaceae.*Automatic/);
  assert.equal(data.writes.length, 1);
});

async function chooseCataloguePhoto() {
  const input = [...document.querySelectorAll('input[type="file"]:not([capture])')].find(
    (item) => !item.closest('section[hidden]'),
  );
  assert.ok(input);
  await act(async () => {
    Object.defineProperty(input, 'files', {
      configurable: true,
      value: [new File(['test image'], 'garden.png', { type: 'image/png' })],
    });
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  assert.ok([...document.querySelectorAll('form img')].some((item) => !item.closest('section[hidden]')));
}

test('cultivar photos can be set on creation and replaced or removed in the cultivar editor', async () => {
  const data = fixture();
  await open(CataloguePage, { userId: 'admin', onBack() {} }, data);
  await change('catalogue-section', 'plant_cultivars');
  await click('Add entry');
  await change('reference-plant_type_id', 'crop');
  await change('reference-name', 'New cultivar');
  await chooseCataloguePhoto();
  await click('Save entry');
  assert.match(data.writes.at(-1).details.photo_path, /^catalogue\//);

  await click('Back to catalogue');
  const edit = document.querySelector('[data-detail-entry="cultivar"]');
  await act(async () => edit.click());
  await chooseCataloguePhoto();
  await click('Save');
  assert.match(data.writes.at(-1).photoPath, /^catalogue\//);
  await click('Remove photo');
  await click('Save');
  assert.equal(data.writes.at(-1).photoPath, null);
  assert.deepEqual(
    data.photos.map((photo) => photo.type),
    ['image/webp', 'image/webp'],
  );
});

test('product creation and editing support photos and readers have preview-only access', async () => {
  const data = fixture();
  await open(CataloguePage, { userId: 'admin', onBack() {} }, data);
  await click('Products');
  await click('Add product');
  await change('ground-name', 'New product');
  await change('ground-category', 'products-organic');
  await chooseCataloguePhoto();
  await click('Save entry');
  assert.match(data.writes.at(-1).details.photo_path, /^catalogue\//);
  const firstPath = data.writes.at(-1).details.photo_path;
  await chooseCataloguePhoto();
  await click('Save entry');
  assert.notEqual(data.writes.at(-1).details.photo_path, firstPath);
  await act(async () => root.unmount());
  data.ground.isAdmin = false;
  await open(CataloguePage, { userId: 'reader', onBack() {} }, data);
  await click('Products');
  await click('View New product');
  assert.ok(document.querySelector('form img'));
  assert.equal(button('Take photo'), undefined);
  assert.equal(button('Remove photo'), undefined);
});
