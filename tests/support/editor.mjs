/*
 * Loads the garden workspace for the UI tests with stand-ins for every repository
 * and, unless a test asks for the real one, for the canvas.
 */

import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';

import { cleanupModules, loadModule, moduleDirectory as directory } from './loader.mjs';

const catalogue = join(directory, 'catalogue.mjs');
const ground = join(directory, 'ground.mjs');
const mulch = join(directory, 'mulch.mjs');
const mixtures = join(directory, 'mixtures.mjs');
const references = join(directory, 'references.mjs');

writeFileSync(
  references,
  `export const saveReference = async () => { throw Error('Unexpected reference write'); };
export const removeCultivar = async () => { throw Error('Unexpected cultivar removal'); };
export const loadReferenceData = async () => {
  if (globalThis.__editorFixture.referenceLoad) return globalThis.__editorFixture.referenceLoad();
  return globalThis.__editorFixture.references ?? { plant_cultivars: [], plant_guidance: [], plant_depths: [], calendar_profiles: [], calendar_coverage: [], plant_calendar_entries: [], rotation_rules: [], mulch_categories: [], plant_types: [], plant_families: [], calendar_windows: [], isAdmin: false };
};`,
);

writeFileSync(
  mixtures,
  `export const loadSeedMixtures = async () => globalThis.__editorFixture.seedMixtures ?? [];
export const saveSeedMixture = async () => { throw Error('Seed mixture editing is outside this fixture'); };`,
);

const repository = join(directory, 'repository.mjs');
const canvas = join(directory, 'canvas.mjs');
const gardenCanvas = join(directory, 'garden-canvas.mjs');
const history = join(directory, 'history.mjs');
const editing = join(directory, 'history-editing.mjs');
const konva = join(directory, 'konva.mjs');
const tasks = join(directory, 'tasks.mjs');

writeFileSync(
  tasks,
  `export const taskError = e => e instanceof Error ? e : new Error('Task unavailable');
export const loadWork=async()=>{const f=globalThis.__editorFixture;return {tasks:structuredClone(f.tasks??[]),events:structuredClone((f.historyEvents??[]).map(e=>({...e,deleted:false}))),planningAvailable:f.planningAvailable??false}};`,
);

writeFileSync(
  catalogue,
  `export const loadCatalogue = async () => globalThis.__editorFixture.catalogue;
  export const saveFamily = async () => { throw Error('Unexpected catalogue write'); };
  export const savePlant = saveFamily; export const saveRule = saveFamily;`,
);

writeFileSync(
  ground,
  `export const useGroundCatalogue = () => ({
  data: globalThis.__editorFixture.groundCatalogue, loading: false, error: false, retry: () => {},
});
export const saveGroundCatalogue = async () => { throw Error('Unexpected product catalogue write'); };
export const removePreparationRate = saveGroundCatalogue;`,
);

writeFileSync(
  mulch,
  `export const loadMulchCatalogue = async () => globalThis.__editorFixture.mulchCatalogue ?? { types: [], isAdmin: false };
  export const removeMulchType = async () => { throw Error('Unexpected mulch catalogue removal'); };
  export const saveMulchType = async () => { throw Error('Unexpected mulch catalogue write'); };`,
);

writeFileSync(
  repository,
  `export const listGardens = async () => structuredClone(globalThis.__page?.store?.gardens ?? []);
export const createGarden = async () => { throw Error('Garden creation is outside this fixture'); };
export const deleteGarden = async () => { throw Error('Garden deletion is outside this fixture'); };
export const saveGardenName = async (current, name) => ({ ...current, name, version: current.version + 1 });
export const saveGardenLocation = async (current, location) => ({ ...current, location, version: current.version + 1 });
export const loadGarden = async (id) => {
  const fixture=globalThis.__editorFixture;
  return structuredClone(fixture.currentGarden ?? { ...fixture.historyDocument,id,ownerId:'owner-a',version:1,updatedAt:'2026-11-16T12:00:00Z' });
};`,
);

writeFileSync(
  canvas,
  `import { createElement } from 'react';
  import { useScopedId } from ${JSON.stringify(resolve('src/shared/ui/FieldScope.tsx'))};
  export const BedPlantingMarks = () => null;
  export const AreaPlanCanvas = (grouped) => {
    const { selection, handlers, camera, mode, focus, ...rest } = grouped;
    const { keyboard, ...picked } = selection ?? {};
    const props = { ...rest, ...picked, keyboardSelection: keyboard, ...handlers, cameraCommand: camera?.command,
      panning: camera?.panning, ...mode, focus: focus?.area, focusZoom: focus?.zoom };
    const id = useScopedId('bed-area-canvas');
    const keyboardEnabled = !props.focus && (!props.readOnly || props.keyboardSelection);
    globalThis.__areaCanvas = props; globalThis.__editorCanvas = props;
    return createElement('div', { 'data-testid': 'bed-canvas', id: keyboardEnabled ? id : undefined,
      tabIndex: keyboardEnabled ? 0 : undefined });
  };`,
);

writeFileSync(
  gardenCanvas,
  `import { createElement } from 'react';
  export const gardenCanvasId = 'garden-canvas';
  export const GardenCanvas = (grouped) => {
    const { selection, camera, handlers, mode, ...rest } = grouped;
    const props = { ...rest, ...selection, cameraCommand: camera?.command, panning: camera?.panning, ...handlers, ...mode };
    globalThis.__gardenCanvas = props;
    return createElement('button', { ref: node => { if (node) node.fixtureProps = props; }, disabled: !props.beds.length, onClick: () => props.onSelect(props.beds[0].id, { activate: true }) }, 'Select fixture bed'); };`,
);

writeFileSync(
  history,
  `export const loadSuggestionHistory = async () => {
    const fixture = globalThis.__editorFixture;
    fixture.suggestionReads = (fixture.suggestionReads ?? 0) + 1;
    if (fixture.suggestionHistoryLoad) return fixture.suggestionHistoryLoad();
    return structuredClone(fixture.historyEvents ?? []);
  };
  export const historyError = (error) => error instanceof Error ? error : new Error('History unavailable');
  export const loadGardenEvent = async (gardenId, id) => {
    if (globalThis.__editorFixture.historyLoad) return globalThis.__editorFixture.historyLoad(id);
    return structuredClone(globalThis.__editorFixture.historyEvents.find(event => event.id === id));
  };`,
);

writeFileSync(
  editing,
  `export const deleteHistoryEntry = async(gardenId,eventId,version,requestId) => {
  const fixture=globalThis.__editorFixture;
  fixture.historyDeletes??=[];fixture.historyDeletes.push({gardenId,eventId,version,requestId});
  await fixture.historyDelete?.();
  const event=fixture.historyEvents.find(item=>item.id===eventId);
  if(event&&(event.eventVersion??1)!==version)throw Object.assign(Error('History record changed'),{conflict:true});
  fixture.historyEvents=fixture.historyEvents.filter(item=>item.id!==eventId);
};
export const saveHistoricalEvent = async (gardenId,draft,{eventId,document,details},requestId) => {
  const fixture=globalThis.__editorFixture;
  fixture.historyEdits??=[];fixture.historyEdits.push({gardenId,draft:structuredClone(draft),document:structuredClone(document),details:{...details},eventId,requestId});
  await fixture.historyEditSave?.();
  const stored=fixture.historyEvents?.find(item=>item.id===eventId);
  if(stored&&(stored.eventVersion??1)!==(draft.event?.eventVersion??1))throw Object.assign(Error('History record changed'),{conflict:true});
  const event={...draft.event,...details,id:eventId,gardenId,kind:draft.kind,bedId:draft.bedId,status:'completed',
    eventVersion:stored?(stored.eventVersion??1)+1:1,order:stored?.order??(fixture.historyEvents?.length??0)+1,
    sourceVersion:1,recordedAt:stored?.recordedAt??'2026-11-16T12:00:00Z',document:structuredClone(document)};
  fixture.historyEvents=[...(fixture.historyEvents??[]).filter(item=>item.id!==eventId),event];return event;
};`,
);

writeFileSync(
  konva,
  `import { createElement } from 'react';
  export const Group = (props) => { globalThis.__shapeGroup = props; return createElement('div', null, props.children); };
  export const Rect = () => null;
  export const Shape = (props) => { globalThis.__gridShape = props; return null; };
  export const Circle = (props) => { globalThis.__resizeHandles?.push(props); return null; };`,
);

export const editorFixturePlugin = (realCanvas = false) => ({
  name: 'editor-fixtures',
  enforce: 'pre',
  resolveId(source) {
    if (source.endsWith('/preparePhoto')) return resolve('tests/support/fixtures/notes-ui.mjs');
    if (source.endsWith('/noteRepository')) return resolve('tests/support/fixtures/notes-ui.mjs');
    if (source.endsWith('/timelineRepository')) return resolve('tests/support/fixtures/timeline.mjs');
    if (source.endsWith('/draftRepository')) return resolve('tests/support/fixtures/timeline.mjs');
    if (source.endsWith('/activityRepository')) return resolve('tests/support/fixtures/timeline.mjs');
    if (source.endsWith('/recordedSeedbedRepository')) return resolve('tests/support/fixtures/timeline.mjs');
    if (source.endsWith('/composterRepository')) return resolve('tests/support/fixtures/timeline.mjs');
    if (source.endsWith('/referenceRepository')) return references;
    if (source.endsWith('/groundRepository')) return ground;
    if (source.endsWith('/catalogueRepository')) return catalogue;
    if (source.endsWith('/mulchCatalogueRepository')) return mulch;
    if (source.endsWith('/seedMixtureRepository')) return mixtures;
    if (source.endsWith('/taskRepository')) return tasks;
    if (source.endsWith('/gardenRepository')) return repository;
    if (!realCanvas && (source.endsWith('/BedPlantingMarks') || source.endsWith('/AreaPlanCanvas'))) return canvas;
    if (!realCanvas && source.endsWith('/GardenCanvas')) return gardenCanvas;
    if (source.endsWith('/historyRepository')) return history;
    if (source.endsWith('/historyEditingRepository')) return editing;
    if (!realCanvas && source === 'react-konva') return konva;
  },
});

/** React stays out of the bundle so the components and the test's renderer share one copy. */
export const loadEditor = () =>
  loadModule('tests/support/editor-modules.ts', 'editor', {
    plugins: [editorFixturePlugin()],
    external: ['react', 'react-dom', 'react/jsx-runtime'],
  });

export const cleanupEditor = cleanupModules;

/** A copy of the history records the editor stand-ins hold now, for `assertNoHistoryWrite`. */
export const historySnapshot = () => structuredClone(globalThis.__editorFixture.historyEvents ?? []);

/** Fails when the screen recorded, edited or deleted history, or wrote a draft, since `before` was taken. */
export function assertNoHistoryWrite(before) {
  const fixture = globalThis.__editorFixture;
  assert.deepEqual(fixture.historyEvents ?? [], before, 'no history record was written');
  assert.equal(fixture.historyEdits, undefined, 'no history record was edited');
  assert.equal(fixture.historyDeletes, undefined, 'no history record was deleted');
  assert.equal(fixture.draftWrites, undefined, 'no draft was written');
}
