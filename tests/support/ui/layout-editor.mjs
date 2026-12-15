/*
 * The harness of the layout editor UI tests: a jsdom page, the garden page built with
 * stand-in repositories (tests/support/editor.mjs), the fixture the stand-ins read, and
 * the helpers the tests drive the page with. Importing this file sets all of that up and
 * registers the clean-up after each test.
 */

import assert from 'node:assert/strict';
import { after } from 'node:test';

import { canvasProps, loadEditor, cleanupEditor } from '../editor.mjs';
import { straw, chips } from '../fixtures/mulch.mjs';
import { patternArea } from '../fixtures/patterns.mjs';
import { bed, snapshot } from '../fixtures/planting.mjs';
import { shellRoot } from '../shell.mjs';
import { layoutEditorFixture } from '../stand-ins/fixtureBuilders.ts';
import { act, createElement, createRoot as createReactRoot, disclosureNote, root, setRoot } from './dom.mjs';

export { act, canvasProps, createElement, disclosureNote, layoutEditorFixture, root, setRoot };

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
  BedForm,
  PlantEntryForm,
  WorkspaceNavigation,
  useWorkspaceNavigation,
  WorkspaceShell,
} = await loadEditor();

export const createRoot = shellRoot({ createRoot: createReactRoot, createElement, WorkspaceShell });
export let renderEditorLocale, currentTranslations;

function TranslationCapture() {
  currentTranslations = useCatalogueTranslations();
  return null;
}

after(cleanupEditor);

export const button = (label) =>
  [...document.querySelectorAll('button')].find(
    (item) =>
      !item.closest('[hidden]') && (item.textContent.trim() === label || item.getAttribute('aria-label') === label),
  );

export const click = async (label) => {
  const item = button(label);
  assert.ok(item, `Missing button: ${label}`);
  assert.equal(item.disabled, false, `${label} is disabled`);
  await act(async () => item.click());
};

/** Clears the selection on the garden canvas, as a tap on empty ground does. */
export async function deselectBed() {
  const garden = canvasProps('garden');
  assert.ok(garden, 'deselectBed needs the garden canvas on screen');
  await act(async () => garden.selection.onSelect(null, { activate: false }));
}

/** Opens Garden settings from the garden's More menu. */
export async function openGardenSettings() {
  assert.ok(button('More'), 'openGardenSettings needs the More menu of the garden, with no bed selected');
  await click('More');
  await click('Garden settings');
}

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

export async function selectArea(id = canvasProps().selection.selectedId ?? canvasProps().plan.areas[0]?.id) {
  assert.ok(id, 'The fixture needs an area to select on the bed');
  await act(async () => canvasProps().selection.onSelect(id));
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

/**
 * Opens `currentBed` in the bed editor of a one-garden layout editor. The options that are not
 * the harness's own (below) are fixture keys, checked by layoutEditorFixture.
 */
export async function openBed(currentBed = bed, options = {}) {
  const {
    prepare,
    otherBeds,
    location,
    onReload,
    onOpenCalendar,
    onDeleteGarden,
    translationData,
    locale,
    selectArea: selectFirst,
    ...values
  } = options;
  globalThis.__fixture = layoutEditorFixture({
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
    ...values,
  });
  // The stand-ins hand out copies, so a test changes the catalogue before the editor reads it.
  prepare?.(globalThis.__fixture);
  setRoot(createRoot(document.getElementById('root')));
  const editorPage = createElement(GardenPage, {
    user: { id: 'owner-a' },
    garden: {
      id: 'garden-a',
      ownerId: 'owner-a',
      name: 'Garden',
      dimensions: { widthCm: 500, lengthCm: 500 },
      beds: [currentBed, ...(otherBeds ?? [])],
      version: 1,
      updatedAt: '2026-01-01',
      location,
    },
    pickerOpen: false,
    actions: {
      onSaved: () => {},
      onChooseGardens: () => {},
      onReload: onReload ?? (async () => {}),
      onDiscardChanges: () => {},
      onOpenCalendar,
      onDeleteGarden,
    },
  });
  renderEditorLocale = async (shownLocale) =>
    act(async () =>
      root.render(
        createElement(
          I18nProvider,
          { locale: shownLocale },
          translationData
            ? createElement(
                CatalogueTranslationsProvider,
                { userId: 'owner-a', initial: translationData },
                createElement(TranslationCapture),
                editorPage,
              )
            : editorPage,
        ),
      ),
    );
  await renderEditorLocale(locale ?? 'en');
  await click('Select fixture bed');
  await click(locale?.startsWith('it') ? 'Modifica proda' : 'Edit bed');
  if (selectFirst !== false && canvasProps().plan.areas.length) await selectArea();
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
  canvasProps().plan.areas.find((area) => area.id === canvasProps().selection.selectedId);

export const latestPlan = () => globalThis.__fixture.saves.at(-1).beds[0].areaPlan;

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
