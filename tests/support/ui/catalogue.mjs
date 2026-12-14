/*
 * The harness of the catalogue page UI tests: a jsdom page, the catalogue page and the
 * gardens workspace built with stand-in repositories, a fixture that the stand-ins read
 * through `globalThis.__page`, and the helpers the tests drive the page with. Importing
 * this file sets all of that up and registers the clean-up after each test.
 */

import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { after, afterEach } from 'node:test';

import { JSDOM } from 'jsdom';

import { cleanupModules, loadModule, moduleDirectory as directory } from '../loader.mjs';
import { shellRoot } from '../shell.mjs';

const fixtures = {
  cataloguePhotoRepository: `
    export const stageCataloguePhoto = async (id, file) => {
      const fixture=globalThis.__page;
      (fixture.photos ??= []).push({id, type:file.type});
      return 'catalogue/'+id;
    };`,
  photoRepository: `
    export const downloadPhoto = async () => new Blob(['photo'], {type:'image/webp'});`,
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
    import { GardenStorageError } from ${JSON.stringify(resolve('src/shared/errors/gardenErrors.ts'))};
    export const removeCatalogueEntry = async (kind, current) => {
      const data = globalThis.__page; data.removals ??= []; data.removals.push({ kind, current });
      if (data.removalError) throw new GardenStorageError('Dependency', { translationKey: data.removalErrorKey ?? 'catalogue.removalInUse' });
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
    import { cropChanges,cropDetailsPayload } from ${JSON.stringify(resolve('src/features/catalogue/plants/utils/cropEditor.ts'))};
    export const saveCropEditor=async({cropId,cultivarId,version,cropVersion},{draft,initial},photoPath)=>{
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
  taskRepository: `import {GardenStorageError} from ${JSON.stringify(resolve('src/shared/errors/gardenErrors.ts'))};
    export const taskError=error=>error instanceof Error?error:new GardenStorageError('Task request failed');
    export const loadWork=async ids=>{const p=globalThis.__page;p.workReads??=[];p.workReads.push(ids);if(p.workGate)await p.workGate;if(p.workError)throw Error('Work unavailable');return structuredClone({tasks:(p.tasks??[]).filter(t=>ids.includes(t.gardenId)),events:(p.workEvents??[]).filter(e=>ids.includes(e.gardenId)),planningAvailable:p.planningAvailable??true,checklistAvailable:p.checklistAvailable??true})};`,
  GardenPage: `import { createElement, useEffect, useState } from 'react';
    import { WorkspaceNav } from ${JSON.stringify(resolve('src/shared/navigation/WorkspaceNav.tsx'))};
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
export const { act, createElement } = await import('react');
const { createRoot: createReactRoot } = await import('react-dom/client');

const built = await loadModule('tests/support/catalogue-page-modules.ts', 'ui', {
  plugins: [
    {
      name: 'page-fixtures',
      enforce: 'pre',
      resolveId(source) {
        return Object.entries(aliases).find(([name]) => source.endsWith('/' + name))?.[1];
      },
    },
  ],
  external: ['react', 'react-dom', 'react/jsx-runtime'],
});

export const { CataloguePage, GardensWorkspace, GrowingCalendar, CatalogueTranslationsProvider, I18nProvider } = built;

const createRoot = shellRoot({ createRoot: createReactRoot, createElement, WorkspaceShell: built.WorkspaceShell });
export let root;

afterEach(async () => {
  if (root) await act(async () => root.unmount());
  root = null;
  window.sessionStorage.clear();
});

after(async () => {
  dom.window.close();
  cleanupModules();
});

export const button = (text) =>
  [...document.querySelectorAll('button')].find(
    (item) =>
      (item.textContent.trim() === text || item.getAttribute('aria-label') === text) && !item.closest('[hidden]'),
  );

export async function click(text) {
  if (!button(text) && ['Gardens', 'Catalogue', 'Calendar'].includes(text) && button('Menu'))
    await act(async () => button('Menu').click());
  assert.ok(button(text), 'Missing ' + text);
  await act(async () => button(text).click());
}

export async function change(id, value) {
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

export function fixture(isAdmin = true) {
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

export async function open(Component, props, data = fixture()) {
  globalThis.__page = data;
  root = createRoot(document.getElementById('root'));
  await act(async () => root.render(createElement(Component, props)));
}

export function navigationFixture(admin = true) {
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
