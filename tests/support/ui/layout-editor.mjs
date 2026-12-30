/*
 * The harness of the layout editor UI tests: a jsdom page, the garden page built with
 * stand-in repositories (tests/support/editor.mjs), the fixture the stand-ins read, and
 * the helpers the tests drive the page with. Importing this file sets all of that up and
 * registers the clean-up after each test.
 */

import assert from 'node:assert/strict';
import { after } from 'node:test';

import { cameraMoves, canvasProps, loadEditor, cleanupEditor } from '../editor.mjs';
import { straw, chips } from '../fixtures/mulch.mjs';
import { patternArea } from '../fixtures/patterns.mjs';
import { bed, snapshot } from '../fixtures/planting.mjs';
import { account, signedIn } from '../session.mjs';
import { shellRoot } from '../shell.mjs';
import { layoutEditorFixture } from '../stand-ins/fixtureBuilders.ts';
import {
  act,
  createElement,
  createRoot as createReactRoot,
  freshRoot,
  disclosureNote,
  plannedIdeas,
  emulatePhone,
  queries,
  root,
  setRoot,
} from './dom.mjs';
import { inWorkspace } from './navigation.mjs';

export {
  act,
  cameraMoves,
  canvasProps,
  createElement,
  disclosureNote,
  plannedIdeas,
  emulatePhone,
  layoutEditorFixture,
  root,
  setRoot,
};

export const {
  DeleteGardenDialog,
  dataError,
  GardenSharingPanel,
  I18nProvider,
  useBedEditor,
  useBedSuggestions,
  GardenPage,
  GardenGrid,
  BedResizeHandles,
  AreaCanvasInfo,
  BedShape,
  BedForm,
  PlantEntryForm,
  WorkspaceNavigationProvider,
  useWorkspaceNavigation,
  AppProviders,
  AuthServiceProvider,
  supabaseAuth,
  SessionProvider,
} = await loadEditor();

/** Every test of the editor is signed in as owner-a. */
export const createRoot = shellRoot({
  createRoot: createReactRoot,
  createElement,
  AppProviders,
  AuthServiceProvider,
  supabaseAuth,
  SessionProvider,
  session: signedIn(account('owner-a')),
});

export let renderEditorLocale;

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
  await act(async () => garden.selection.onSelect(null, { openDetails: false }));
}

export async function type(id, value) {
  const input = document.getElementById(id);
  assert.ok(input);
  await act(async () => {
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(input, value);
    input.dispatchEvent(new window.Event('input', { bubbles: true }));
  });
}

/** Types in a field that has the focus, as a person does. The value is not left yet. */
export async function typeIn(id, value) {
  await act(async () => document.getElementById(id).focus());
  await type(id, value);
}

/** Moves the focus out of the field that has it; its reason shows just after, once a press would be over. */
export async function leaveField() {
  await act(async () => {
    document.activeElement.blur();
    await new Promise((done) => setTimeout(done));
  });
}

/** What the field `id` is described by, one text for each note that has any. */
export const fieldNotes = (id) =>
  (document.getElementById(id).getAttribute('aria-describedby') ?? '')
    .split(' ')
    .map((note) => document.getElementById(note)?.textContent)
    .filter(Boolean);

/** Whether the field `id` is marked as wrong. */
export const markedWrong = (id) => document.getElementById(id).getAttribute('aria-invalid') === 'true';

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

/**
 * Marks the catalogue out of date in the test's store, as a catalogue save does: the open editor
 * reads it again from the fixture as the test has changed it. Leaves the first area selected.
 */
export async function readCatalogueAgain() {
  await act(async () => queries().invalidateQueries({ queryKey: ['catalogue'] }));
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
    translationData,
    locale,
    selectArea: selectFirst,
    seedbed,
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
        components: [{ cropId: 'type-a', cultivarId: null, percentage: 100 }],
      },
    ],
    mulchCatalogue: { types: [straw, chips] },
    catalogue: {
      families: [{ id: 'family-a', name: 'Family A', notes: '', version: 1, plantSpacingCm: 30, rowSpacingCm: 40 }],
      crops: [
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
    ...(translationData ? { translations: translationData } : {}),
    ...values,
  });
  // The stand-ins hand out copies, so a test changes the catalogue before the editor reads it.
  prepare?.(globalThis.__fixture);
  await freshRoot(createRoot);
  const editorPage = inWorkspace(
    { WorkspaceNavigationProvider },
    createElement(GardenPage, {
      garden: {
        id: 'garden-a',
        ownerId: 'owner-a',
        name: 'Garden',
        dimensions: { widthCm: 500, lengthCm: 500 },
        beds: [currentBed, ...(otherBeds ?? [])],
        ...(seedbed ? { seedbed } : {}),
        version: 1,
        updatedAt: '2026-01-01',
        location,
      },
      screenCallbacks: {
        onSaved: () => {},
        onReload: onReload ?? (async () => {}),
        onDiscardChanges: () => {},
      },
    }),
  );
  renderEditorLocale = async (shownLocale) =>
    act(async () => root.render(createElement(I18nProvider, { locale: shownLocale }, editorPage)));
  await renderEditorLocale(locale ?? 'en');
  await click('Select fixture bed');
  await click(locale?.startsWith('it') ? 'Modifica proda' : 'Edit bed');
  if (selectFirst !== false && canvasProps().plan.areas.length) await selectArea();
}

export const suggestionsPanel = () => document.querySelector('section[aria-label="Suggestions"]');

export const mixedOptions = () => ({
  catalogue: {
    rules: [],
    families: [{ id: 'family-a', name: 'Family A', notes: '', version: 1, plantSpacingCm: 30, rowSpacingCm: 40 }],
    crops: [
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

/** The tick boxes of a tool that changes several areas together: the one for all of them, then one for each area. */
export const areaBoxes = () => [...document.querySelectorAll('fieldset input[type="checkbox"]')];

export const replacementOptions = () => {
  const options = mixedOptions();
  options.catalogue.crops.push({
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
      cropId: 'type-c',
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
  area.pattern.components.forEach((entry, index) => {
    entry.crop = {
      ...snapshot,
      id: index ? 'type-b' : 'type-a',
      name: index ? 'Type B' : 'Type A',
      borderDistanceCm: 15,
    };
  });
  return area;
};
