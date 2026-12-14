/*
 * The harness of the layout editor UI tests: a jsdom page, the garden page built with
 * stand-in repositories (tests/support/editor.mjs), the fixture the stand-ins read, and
 * the helpers the tests drive the page with. Importing this file sets all of that up and
 * registers the clean-up after each test.
 */

import assert from 'node:assert/strict';
import { after, afterEach } from 'node:test';

import { JSDOM } from 'jsdom';

import { loadEditor, cleanupEditor } from '../editor.mjs';
import { straw, chips } from '../fixtures/mulch.mjs';
import { patternArea } from '../fixtures/patterns.mjs';
import { bed, snapshot } from '../fixtures/planting.mjs';
import { shellRoot } from '../shell.mjs';

const dom = new JSDOM('<!doctype html><div id="root"></div>', { url: 'http://localhost/' });

for (const key of [
  'window',
  'document',
  'HTMLElement',
  'Element',
  'HTMLInputElement',
  'HTMLSelectElement',
  'Event',
  'MouseEvent',
  'KeyboardEvent',
])
  globalThis[key] = dom.window[key];

window.HTMLDialogElement.prototype.showModal = function () {
  this.setAttribute('open', '');
};

window.HTMLDialogElement.prototype.close = function () {
  this.removeAttribute('open');
};

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
export const { act, createElement } = await import('react');
const { createRoot: createReactRoot } = await import('react-dom/client');

export const {
  CatalogueTranslationsProvider,
  useCatalogueTranslations,
  DeleteGardenDialog,
  GardenSharingPanel,
  I18nProvider,
  useBedEditor,
  GardenPage,
  GardenGrid,
  BedResizeHandles,
  AreaCanvasInfo,
  BedShape,
  PlantEntryForm,
  WorkspaceNavigation,
  useWorkspaceNavigation,
  WorkspaceShell,
} = await loadEditor();

export const createRoot = shellRoot({ createRoot: createReactRoot, createElement, WorkspaceShell });
export let root, renderEditorLocale, currentTranslations;

function TranslationCapture() {
  currentTranslations = useCatalogueTranslations();
  return null;
}

afterEach(async () => {
  if (root) await act(async () => root.unmount());
  root = null;
});

after(() => {
  dom.window.close();
  cleanupEditor();
});

export const button = (label) =>
  [...document.querySelectorAll('button')].find(
    (item) =>
      !item.closest('[hidden]') && (item.textContent.trim() === label || item.getAttribute('aria-label') === label),
  );

export const click = async (label) => {
  if (
    ['Summary', 'Add bed', 'Garden settings'].includes(label) &&
    !button(label) &&
    !document.querySelector('[data-testid="bed-canvas"]')
  ) {
    await act(async () => globalThis.__gardenCanvas.onSelect(null, { activate: false }));
    if (label === 'Garden settings') await act(async () => button('More').click());
  }
  const item = button(label);
  assert.ok(item, `Missing button: ${label}`);
  assert.equal(item.disabled, false, `${label} is disabled`);
  await act(async () => item.click());
};

export async function type(id, value) {
  const input = document.getElementById(id);
  assert.ok(input);
  await act(async () => {
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(input, value);
    input.dispatchEvent(new window.Event('input', { bubbles: true }));
  });
}

export async function choose(id, value) {
  const input = document.getElementById(id);
  assert.ok(input);
  await act(async () => {
    input.value = value;
    input.dispatchEvent(new window.Event('change', { bubbles: true }));
  });
}

export async function selectArea(
  id = globalThis.__editorCanvas.selectedId ?? globalThis.__editorCanvas.plan.areas[0]?.id,
) {
  assert.ok(id, 'The fixture needs an area to select on the bed');
  await act(async () => globalThis.__editorCanvas.onSelect(id));
}

export async function refreshAreaReferences() {
  await click('Settings');
  await act(async () => document.querySelector('#bed-inspector summary').click());
  await click('Refresh area references');
  await selectArea();
}

export async function confirmDeleteAllAreas() {
  const dialog = [...document.querySelectorAll('dialog[open]')].at(-1);
  const confirm = [...dialog.querySelectorAll('button')].find((item) => item.textContent === 'Delete all areas');
  assert.ok(confirm);
  await act(async () => confirm.click());
}

export async function openBed(currentBed = bed, options = {}) {
  globalThis.__editorFixture = {
    saves: [],
    save: async () => {},
    seedMixtures: [
      {
        id: 'default-mix',
        name: 'Demo mixture',
        notes: 'Fixture',
        version: 1,
        components: [{ plantTypeId: 'type-a', cultivarId: null, percentage: 100 }],
      },
    ],
    mulchCatalogue: { isAdmin: false, types: [straw, chips] },
    catalogue: {
      isAdmin: false,
      families: [{ id: 'family-a', name: 'Family A', notes: '', version: 1, plantSpacingCm: 30, rowSpacingCm: 40 }],
      plants: [
        {
          id: 'type-a',
          familyId: 'family-a',
          name: 'Type A',
          notes: '',
          version: 1,
          plantSpacingCm: null,
          rowSpacingCm: null,
        },
      ],
      rules: [],
    },
    ...options,
  };
  root = createRoot(document.getElementById('root'));
  const editorPage = createElement(GardenPage, {
    user: { id: 'owner-a' },
    garden: {
      id: 'garden-a',
      ownerId: 'owner-a',
      name: 'Garden',
      dimensions: { widthCm: 500, lengthCm: 500 },
      beds: [currentBed, ...(options.otherBeds ?? [])],
      version: 1,
      updatedAt: '2026-01-01',
      location: options.location,
    },
    pickerOpen: false,
    actions: {
      onSaved: () => {},
      onChooseGardens: () => {},
      onReload: options.onReload ?? (async () => {}),
      onDiscardChanges: () => {},
      onOpenCalendar: options.onOpenCalendar,
      onDeleteGarden: options.onDeleteGarden,
    },
  });
  renderEditorLocale = async (locale) =>
    act(async () =>
      root.render(
        createElement(
          I18nProvider,
          { locale },
          options.translationData
            ? createElement(
                CatalogueTranslationsProvider,
                { userId: 'owner-a', initial: options.translationData },
                createElement(TranslationCapture),
                editorPage,
              )
            : editorPage,
        ),
      ),
    );
  await renderEditorLocale(options.locale ?? 'en');
  await click('Select fixture bed');
  await click(options.locale?.startsWith('it') ? 'Modifica proda' : 'Edit bed');
  if (options.selectArea !== false && globalThis.__editorCanvas.plan.areas.length) await selectArea();
}

export const suggestionsPanel = () => document.querySelector('section[aria-label="Suggestions"]');

export const mixedOptions = () => ({
  catalogue: {
    isAdmin: false,
    rules: [],
    families: [{ id: 'family-a', name: 'Family A', notes: '', version: 1, plantSpacingCm: 30, rowSpacingCm: 40 }],
    plants: [
      {
        id: 'type-a',
        name: 'Type A',
        familyId: 'family-a',
        version: 1,
        notes: '',
        plantSpacingCm: 30,
        rowSpacingCm: 40,
      },
      {
        id: 'type-b',
        name: 'Type B',
        familyId: 'family-a',
        version: 1,
        notes: '',
        plantSpacingCm: 20,
        rowSpacingCm: 40,
      },
    ],
  },
});

export const currentArea = () =>
  globalThis.__editorCanvas.plan.areas.find((area) => area.id === globalThis.__editorCanvas.selectedId);

export const latestPlan = () => globalThis.__editorFixture.saves.at(-1).beds[0].areaPlan;

export const replacementOptions = () => {
  const options = mixedOptions();
  options.catalogue.plants.push({
    id: 'type-c',
    name: 'Type C',
    familyId: 'family-a',
    version: 1,
    notes: '',
    plantSpacingCm: 50,
    rowSpacingCm: 60,
    borderDistanceCm: 15,
  });
  options.catalogue.cultivars = [
    {
      id: 'compact-c',
      plantTypeId: 'type-c',
      name: 'Compact C',
      version: 1,
      notes: '',
      plantSpacingCm: 10,
      rowSpacingCm: 20,
      borderDistanceCm: 15,
      livingMulchEnabled: null,
    },
  ];
  return options;
};

export const replacementArea = (kind = 'alternating') => {
  const area = patternArea(kind);
  area.pattern.entries.forEach((entry, index) => {
    entry.plant = {
      ...snapshot,
      id: index ? 'type-b' : 'type-a',
      name: index ? 'Type B' : 'Type A',
      borderDistanceCm: 15,
    };
  });
  return area;
};

/** Tests replace `root` through this: an imported binding cannot be assigned. */
export function setRoot(value) {
  root = value;
}
