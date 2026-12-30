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
    import { WorkspaceMenu } from ${JSON.stringify(resolve('src/shared/navigation/WorkspaceMenu.tsx'))};
    export function GardenPage({ active, shell: { onChooseGardens } }) {
      const [draft, setDraft] = useState(0);
      useEffect(() => { globalThis.__fixture.mounts++; }, []);
      return createElement('main', { 'data-testid': 'garden', 'data-paused': !active },
        createElement('p', { id: 'draft-value' }, String(draft)),
        createElement('button', { onClick: () => setDraft(draft + 1) }, 'Edit fixture plan'),
        createElement('button', { onClick: onChooseGardens }, 'Your gardens'), createElement(WorkspaceMenu));
    }`,
  GardenWorkspacePage: `export { GardenPage as GardenWorkspacePage } from './GardenPage.mjs';`,
  AccountPanel: 'export const AccountPanel = () => null;',
};

const aliases = {};

for (const [name, source] of Object.entries(fixtures)) {
  aliases[name] = join(directory, `${name}.mjs`);
  await writeFile(aliases[name], source);
}

import { act, createElement, createRoot as createReactRoot, freshRoot, root, travel, unmount } from './dom.mjs';
import { inWorkspace } from './navigation.mjs';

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

export const { AppShell, I18nProvider } = built;

/** The seasonal guidance as the catalogue shows it, inside the app's navigation. */
export const SeasonalGuidance = (props) =>
  inWorkspace(built, createElement(built.SeasonalGuidance, props), 'catalogue');

/** The catalogue page as the app shows it: its content inside the app's navigation, which Back leaves. */
export const CataloguePage = (props) =>
  createElement(
    built.WorkspaceNavigationProvider,
    { destination: 'catalogue', onNavigate: props.onBack },
    createElement(built.CatalogueContent, props),
  );

// Every test of the catalogue is signed in as admin.
const createRoot = shellRoot({
  createRoot: createReactRoot,
  createElement,
  AppProviders: built.AppProviders,
  AuthServiceProvider: built.AuthServiceProvider,
  supabaseAuth: built.supabaseAuth,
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

/** What every status line of the page says, hidden or not. */
export const statusText = () =>
  [...document.querySelectorAll('[role="status"]')].map((line) => line.textContent).join(' ');

export async function click(text) {
  assert.ok(button(text), 'Missing ' + text);
  assert.equal(button(text).disabled, false, text + ' disabled');
  await act(async () => button(text).click());
}

/** Discards what was changed on a crop's page: the button, then the same words in the question it asks. */
export async function discardChanges() {
  await click('Discard changes');
  const agree = [...document.querySelectorAll('dialog button')].find((item) => item.textContent === 'Discard changes');
  await act(async () => agree.click());
}

/** The buttons of the catalogue's own line of Back, the navigation under its sections while an entry is open. */
export const backLineButtons = () => shownAll('nav[aria-label="Back in the catalogue"] button');

/** The catalogue's own Back, the first button of that line: it is named for where it goes. */
export const entryBack = () => backLineButtons()[0] ?? null;

/** The section the catalogue page shows, as its row of sections marks it. */
export const currentSection = () =>
  document.querySelector('[aria-label="Catalogue sections"] [aria-current="page"]')?.textContent;

/** Presses the catalogue's own Back: to the entry before, or to the list. */
export async function goBack() {
  assert.ok(entryBack(), 'Missing the Back of the catalogue');
  await act(async () => entryBack().click());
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
  products: ['Products', 'Products'],
};

/**
 * Shows a catalogue section: clicks its group (Plants, Calendar, Mulch or Products), then the
 * section. A reader's Products group has one section, shown with no list of sections.
 */
export async function showCatalogueSection(section) {
  assert.ok(sectionLabels[section], 'Unknown catalogue section ' + section);
  const [group, label] = sectionLabels[section];
  await click(group);
  const target = [...document.querySelectorAll('[aria-label="Catalogue sections"] button')].find(
    (item) => item.textContent.trim() === label,
  );
  if (!target && label === group) return;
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
  const cultivar = {
    id: 'cultivar',
    name: 'Crimson Sweet',
    cropId: crop.id,
    notes: '',
    version: 1,
    plantSpacingCm: null,
    rowSpacingCm: null,
    borderDistanceCm: null,
    livingMulchEnabled: null,
  };
  const references = Object.fromEntries(
    [
      'plant_guidance',
      'plant_depths',
      'calendar_profiles',
      'calendar_coverage',
      'plant_calendar_entries',
      'rotation_rules',
      'care_rules',
      'mulch_categories',
      'calendar_windows',
    ].map((table) => [table, []]),
  );
  Object.assign(references, {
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
    catalogueAdmin: isAdmin,
    productCatalogue: {
      categories: [{ id: 'products-organic', name: 'Organic', version: 1 }],
      products: [
        { id: 'product', name: 'Compost tea', category_id: 'products-organic', notes: '', archived: false, version: 1 },
      ],
    },
    catalogue: {
      families: [family],
      crops: [crop],
      cultivars: [cultivar],
      rules: [],
    },
    references,
    mulchCatalogue: {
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
  await freshRoot(createRoot);
  await act(async () => root.render(createElement(Component, props)));
}

export function navigationFixture(admin = true) {
  const data = fixture(admin);
  const family = { ...data.catalogue.families[0], id: 'family-other', name: 'Solanaceae' };
  const melon = { ...data.catalogue.crops[0], id: 'melon', name: 'Melon' };
  const tomato = { ...data.catalogue.crops[0], id: 'tomato', familyId: family.id, name: 'Tomato' };
  data.catalogue.families.push(family);
  data.catalogue.crops.push(melon, tomato);
  data.catalogue.cultivars.push({ ...data.catalogue.cultivars[0], id: 'sugar-baby', name: 'Sugar Baby' });
  return data;
}

/** The elements of `selector` in what is shown: a section left is kept, hidden. */
export const shownAll = (selector) =>
  [...document.querySelectorAll(selector)].filter((item) => !item.closest('[hidden]'));

/** The title of the entry's page that is open. */
export const entryTitle = () => shownAll('h3')[0].textContent;
