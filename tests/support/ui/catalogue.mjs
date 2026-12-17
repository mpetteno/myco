/*
 * The harness of the catalogue page UI tests: a jsdom page, the catalogue page and the
 * gardens workspace built with the repository stand-ins of tests/support/stand-ins, a fixture they read
 * through `globalThis.__fixture`, and the helpers the tests drive the page with. Importing
 * this file sets all of that up and registers the clean-up after each test.
 */

import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { after } from 'node:test';

import { cleanupModules, loadModule, moduleDirectory as directory } from '../loader.mjs';
import { account, signedIn } from '../session.mjs';
import { shellRoot } from '../shell.mjs';
import { catalogueFixture } from '../stand-ins/fixtureBuilders.ts';
import { standInPlugin } from '../stand-ins/plugin.mjs';

const fixtures = {
  useGardens: 'export const useGardens = () => globalThis.__fixture.store;',
  GardenPage: `import { createElement, useEffect, useState } from 'react';
    import { WorkspaceNav } from ${JSON.stringify(resolve('src/shared/navigation/WorkspaceNav.tsx'))};
    export function GardenPage({ pickerOpen, onChooseGardens, onOpenCalendar }) {
      const [draft, setDraft] = useState(0);
      useEffect(() => { globalThis.__fixture.mounts++; }, []);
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

import { act, createElement, createRoot as createReactRoot, root, setRoot, travel, unmount } from './dom.mjs';

export { act, createElement, root, travel, unmount };

globalThis.requestAnimationFrame = (callback) => {
  callback();
  return 0;
};

window.HTMLElement.prototype.scrollIntoView = function () {};

const built = await loadModule('tests/support/catalogue-page-modules.ts', 'ui', {
  plugins: [
    {
      name: 'page-fixtures',
      enforce: 'pre',
      resolveId(source) {
        return Object.entries(aliases).find(([name]) => source.endsWith('/' + name))?.[1];
      },
    },
    standInPlugin(),
  ],
  external: ['react', 'react-dom', 'react/jsx-runtime'],
});

export const { GardensWorkspace, GrowingCalendar, I18nProvider } = built;

/** The catalogue page as the app shows it: its content inside the app's navigation, which Back leaves. */
export const CataloguePage = (props) =>
  createElement(
    built.WorkspaceNavigation,
    { destination: 'catalogue', onNavigate: props.onBack },
    createElement(built.CatalogueContent, props),
  );

// Every test of the catalogue is signed in as admin.
const createRoot = shellRoot({
  createRoot: createReactRoot,
  createElement,
  WorkspaceShell: built.WorkspaceShell,
  AuthServiceProvider: built.AuthServiceProvider,
  SessionProvider: built.SessionProvider,
  session: signedIn(account('admin')),
});

after(cleanupModules);

export const button = (text) =>
  [...document.querySelectorAll('button')].find(
    (item) =>
      (item.textContent.trim() === text || item.getAttribute('aria-label') === text) && !item.closest('[hidden]'),
  );

/** What the shown alerts of the page say: a page keeps an empty alert line in place for each failure it may report. */
export const alertText = () =>
  [...document.querySelectorAll('[role="alert"]')]
    .filter((item) => !item.closest('[hidden]'))
    .map((item) => item.textContent)
    .join(' ')
    .trim();

export async function click(text) {
  assert.ok(button(text), 'Missing ' + text);
  await act(async () => button(text).click());
}

/** Clicks a Back that returns through the browser's history, and waits until it has arrived. */
export async function clickBack(text) {
  assert.ok(button(text), 'Missing ' + text);
  await travel(() => button(text).click());
}

/** Opens the app's Menu, then the destination `text` in it. */
export async function openFromMenu(text) {
  await click('Menu');
  await click(text);
}

const sectionLabels = {
  families: ['Plants', 'Families'],
  plants: ['Plants', 'Crops'],
  plant_cultivars: ['Plants', 'Cultivars'],
  seed_mixtures: ['Plants', 'Seed mixtures'],
  calendar_profiles: ['Calendar', 'Configure calendars'],
  calendar_coverage: ['Calendar', 'Configure calendar coverage'],
  plant_calendar_entries: ['Calendar', 'Growing calendar'],
  materials: ['Mulch', 'Mulch materials'],
  mulch_categories: ['Mulch', 'Configure mulch categories'],
};

/** Shows a catalogue section: clicks its group (Plants, Calendar or Mulch), then the section. */
export async function showCatalogueSection(section) {
  assert.ok(sectionLabels[section], 'Unknown catalogue section ' + section);
  const [group, label] = sectionLabels[section];
  await click(group);
  const target = [...document.querySelectorAll('[aria-label="Catalogue sections"] button')].find(
    (item) => item.textContent.trim() === label,
  );
  assert.ok(target, `Missing section ${label} in ${group}`);
  await act(async () => target.click());
}

export async function change(id, value) {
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
    crops: [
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
    plant_cultivars: [{ id: 'cultivar', name: 'Crimson Sweet', crop_id: crop.id, notes: '', version: 1 }],
    plant_guidance: [{ id: 'care', crop_id: crop.id, cultivar_id: null, sun_requirement: 'full_sun', version: 1 }],
    plant_depths: [
      {
        id: 'depth',
        crop_id: crop.id,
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
        crop_id: crop.id,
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
        previous_crop_id: crop.id,
        relationship: 'avoid_after',
        notes: '',
        version: 1,
      },
    ],
    mulch_categories: [{ id: 'category', name: 'Organic', code: 'organic', notes: '', version: 1 }],
  });
  return {
    groundCatalogue: {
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
        cropId: row.crop_id,
        plantSpacingCm: null,
        rowSpacingCm: null,
        borderDistanceCm: null,
        livingMulchEnabled: null,
      })),
      rules: [],
    },
    references,
    mulchCatalogue: {
      isAdmin,
      categories: references.mulch_categories,
      types: [{ id: 'straw', name: 'Straw', notes: '', categoryId: 'category', version: 1 }],
    },
    seedMixtures: [
      {
        id: 'mix',
        name: 'Cover mix',
        notes: '',
        version: 3,
        components: [{ cropId: crop.id, cultivarId: 'cultivar', percentage: 100 }],
      },
    ],
    writes: [],
    mounts: 0,
  };
}

export async function open(Component, props, data = fixture()) {
  globalThis.__fixture = catalogueFixture(data);
  setRoot(createRoot(document.getElementById('root')));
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
    data.references.crops.push({
      ...data.references.crops[0],
      id: crop.id,
      name: crop.name,
      family_id: crop.familyId,
    });
  const cultivar = { ...data.catalogue.cultivars[0], id: 'sugar-baby', name: 'Sugar Baby' };
  data.catalogue.cultivars.push(cultivar);
  data.references.plant_cultivars.push({ ...data.references.plant_cultivars[0], id: cultivar.id, name: cultivar.name });
  return data;
}
