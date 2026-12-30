/*
 * Every repository throws only the app's error. One row per function a repository exports: the
 * function is called while no answer comes from the backend, and it must fail with a DataError
 * of kind `offline`, after asking once. A function that asks nothing says so in its row. A new
 * repository, or a new exported function without a row, fails the first two tests.
 * See docs/architecture.md, "Backend boundary".
 */

import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { basename, join } from 'node:path';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { fakeSupabase, fixtureUser } from '../../support/supabase-client.mjs';

const root = new URL('../../../', import.meta.url).pathname;
const repositories = await loadModule('tests/repository/shared/repositories-modules.ts', 'offline');
after(cleanupModules);

// A function that asks the backend nothing itself: it reads a row, builds a value, or is a hook.
const asksNothing = 'asks nothing';

const location = { displayName: 'Milano, Lombardia, Italia', city: 'Milano', countryCode: 'IT', regionCode: 'IT-25' };
const document = { name: 'Garden', dimensions: { widthCm: 500, lengthCm: 300 }, beds: [], location };
const garden = { id: 'garden-a', version: 1 };
const details = { date: '2026-05-02', title: 'Work', notes: '' };
const activity = { id: 'activity-a', gardenId: 'garden-a', version: 1, activityType: 'care' };
const activityDetails = { plannedDate: '2026-05-02', title: 'Water', notes: '' };
const source = { garden: { id: 'garden-a' }, draftId: 'draft-a', version: 1 };
const reviewed = { source, review: { baseId: 'record-a', baseVersion: 1 } };
const draft = { id: 'draft-a', gardenId: 'garden-a', version: 1 };
const layout = { id: 'record-a', gardenId: 'garden-a', version: 1 };
const entry = { id: 'entry-a', version: 1 };
const family = { name: 'Alliums', notes: '', plantSpacingCm: 10, rowSpacingCm: 20 };

const note = {
  id: 'note-a',
  version: 1,
  target: { kind: 'garden' },
  observedOn: '2026-05-02',
  body: 'Seen',
  category: null,
};

const photo = () => new File(['photo'], 'photo.jpg', { type: 'image/jpeg' });

const rows = {
  authRepository: {
    'supabaseAuth.signIn': (m) => m.supabaseAuth.signIn('gardener@example.test', 'Fixture-password!'),
    'supabaseAuth.signUp': (m) => m.supabaseAuth.signUp('gardener@example.test', 'Fixture-password!', 'http://x/'),
    'supabaseAuth.signOut': { signedIn: true, call: (m) => m.supabaseAuth.signOut() },
    // Reports through its callback: tests/repository/account/auth-session.test.mjs.
    'supabaseAuth.observeSession': asksNothing,
    'supabaseAuth.updateLanguage': { signedIn: true, call: (m) => m.supabaseAuth.updateLanguage(fixtureUser.id, 'it') },
    'supabaseAuth.changePassword': { signedIn: true, call: (m) => m.supabaseAuth.changePassword('Fixture-password!') },
    'supabaseAuth.replacePassword': {
      signedIn: true,
      call: (m) => m.supabaseAuth.replacePassword('Fixture-password!', 'A-new-password!'),
    },
    toAppUser: asksNothing,
  },
  calendarSyncRepository: {
    loadFeed: (m) => m.loadFeed('garden-a'),
    saveFeed: (m) => m.saveFeed('garden-a', 'feed-1', { statuses: [], activityTypes: [] }),
    resetFeed: (m) => m.resetFeed('garden-a', 'feed-1'),
    disableFeed: (m) => m.disableFeed('garden-a', 'feed-1'),
    calendarFeedUrl: asksNothing,
  },
  careMarkRepository: {
    loadCareMarks: (m) => m.loadCareMarks(['garden-a']),
    markCare: (m) =>
      m.markCare('garden-a', [{ id: 'mark-a', kind: 'not_followed', ruleId: 'rule-a', cropId: 'crop-a' }]),
    unmarkCare: (m) => m.unmarkCare('garden-a', ['mark-a']),
  },
  catalogueRemovalRepository: {
    removeCatalogueEntry: (m) => m.removeCatalogueEntry('crop', entry),
  },
  catalogueRepository: {
    isCatalogueAdmin: (m) => m.isCatalogueAdmin(),
    loadCatalogue: (m) => m.loadCatalogue(),
    saveFamily: (m) => m.saveFamily(family),
    saveCrop: (m) => m.saveCrop({ ...family, familyId: 'family-a', borderDistanceCm: 10 }),
  },
  translationRepository: {
    loadTranslations: (m) => m.loadTranslations(),
    saveEntryTranslations: (m) =>
      m.saveEntryTranslations({ entity: 'crop', entry_id: 'crop-a', source_version: 1 }, [
        { locale: 'it', fields: { name: 'Porro' } },
      ]),
  },
  mulchCatalogueRepository: {
    removeMulchType: (m) => m.removeMulchType({ ...entry, name: 'Straw', notes: '', categoryId: 'category-a' }),
    loadMulchCatalogue: (m) => m.loadMulchCatalogue(),
    saveMulchType: (m) => m.saveMulchType({ name: 'Straw', notes: '', categoryId: 'category-a' }),
  },
  cataloguePhotoRepository: {
    stageCataloguePhoto: (m) => m.stageCataloguePhoto('photo-a', photo()),
  },
  cropEditorRepository: {
    saveCropEditor: (m) =>
      m.saveCropEditor(
        { cropId: 'crop-a', entryVersion: 1, cropVersion: 1 },
        { draft: { details: {}, rows: [] }, initialDraft: { details: {}, rows: [] } },
        { requestId: 'request-a' },
      ),
  },
  familyRepository: {
    saveFamilyEditor: (m) => m.saveFamilyEditor(family, { ...entry, ...family }, [], crypto.randomUUID()),
  },
  productRepository: {
    loadProductCatalogue: (m) => m.loadProductCatalogue(),
    saveProduct: (m) =>
      m.saveProduct({ name: 'Pine biochar', categoryId: 'organic', notes: '', rate: null }, undefined, 'product-a'),
    saveProductCategory: (m) => m.saveProductCategory({ name: 'Organic', rate: null }, entry),
    archiveProduct: (m) => m.archiveProduct({ ...entry, name: 'Pine biochar', archived: false }, true),
  },
  referenceRepository: {
    loadReferenceTables: (m) => m.loadReferenceTables(),
    saveReference: (m) => m.saveReference('plant_cultivars', { name: 'Musselburgh' }, entry),
  },
  seedMixtureRepository: {
    loadSeedMixtures: (m) => m.loadSeedMixtures(),
    saveSeedMixture: (m) =>
      m.saveSeedMixture({ name: 'Green manure', notes: '', components: [{ cropId: 'crop-a', percentage: 100 }] }),
  },
  catalogueTransferRepository: {
    exportCatalogue: (m) => m.exportCatalogue(),
    catalogueImportEnabled: (m) => m.catalogueImportEnabled(),
    importCatalogue: (m) => m.importCatalogue({ format: 'myco-catalogue', formatVersion: 1, tables: {} }),
  },
  composterRepository: {
    loadComposterReadings: (m) => m.loadComposterReadings('garden-a', 'bin-a', '2026-05-01'),
    recordComposterReading: (m) =>
      m.recordComposterReading(
        { gardenId: 'garden-a', composterId: 'bin-a', layout: { id: 'record-a', version: 1 } },
        { expected: null, requestId: 'request-a', percent: 40, day: '2026-05-01' },
      ),
  },
  gardenTransferRepository: {
    exportGarden: (m) => m.exportGarden('garden-a'),
    importGarden: (m) =>
      m.importGarden('garden-b', { notes: [], records: [], activities: [], dayPhotos: [], photos: {} }),
    loadCatalogueIds: (m) => m.loadCatalogueIds(),
  },
  gardenRepository: {
    listGardens: (m) => m.listGardens(),
    loadGarden: (m) => m.loadGarden('garden-a'),
    loadCoveredRegions: (m) => m.loadCoveredRegions(),
    createGarden: (m) => m.createGarden(document, 'garden-a'),
    saveGardenLocation: (m) => m.saveGardenLocation(garden, location),
    deleteGarden: (m) => m.deleteGarden(garden),
    saveGardenName: (m) => m.saveGardenName(garden, 'Plot'),
    savedGardenFromRow: asksNothing,
  },
  sharingRepository: {
    listGardenMembers: (m) => m.listGardenMembers('garden-a'),
    shareGarden: (m) => m.shareGarden('garden-a', 'friend@example.test'),
    unshareGarden: (m) => m.unshareGarden('garden-a', 'user-b'),
    leaveGarden: (m) => m.leaveGarden('garden-a'),
  },
  noteRepository: {
    listNotes: (m) => m.listNotes('garden-a', {}),
    stageNotePhoto: (m) => m.stageNotePhoto('garden-a', 'photo-a', photo()),
    saveNote: (m) => m.saveNote('garden-a', note, null, 'request-a'),
    deleteNote: (m) => m.deleteNote('garden-a', note),
  },
  activityListRepository: {
    activityFromRow: asksNothing,
    draftSourceFromRow: asksNothing,
    loadGardensWork: (m) => m.loadGardensWork(['garden-a']),
  },
  activityRepository: {
    loadActivity: (m) => m.loadActivity('activity-a'),
    reviseActivity: (m) => m.reviseActivity(activity, activityDetails, 'request-a'),
    cancelActivity: (m) => m.cancelActivity(activity, activityDetails, 'request-a'),
    reviseTransplantBatch: (m) => m.reviseTransplantBatch(activity, { positions: [] }, '2026-05-02', 'request-a'),
    completeActivity: (m) => m.completeActivity(activity, details, 'request-a'),
    reviewDraftActivities: (m) => m.reviewDraftActivities(source),
    scheduleDraftActivities: (m) => m.scheduleDraftActivities(reviewed, [], 'request-a'),
    addActivity: (m) => m.addActivity({ details: { gardenId: 'garden-1' }, done: false }, 'request-a'),
    recordDraftActivities: (m) => m.recordDraftActivities(reviewed, { work: [], date: details.date }, 'request-a'),
    recordDraftActivity: (m) => m.recordDraftActivity(reviewed, { row: {}, details }, 'request-a'),
    saveAmendments: (m) => m.saveAmendments(activity, [], 'request-a'),
    unplanDraftActivity: (m) => m.unplanDraftActivity(source, activity),
  },
  workPhotoRepository: {
    loadWorkPhotos: (m) => m.loadWorkPhotos('garden-a'),
    uploadWorkPhoto: (m) => m.uploadWorkPhoto('garden-a', 'photo-a', photo()),
    saveWorkPhotos: (m) => m.saveWorkPhotos('garden-a', { kind: 'record', id: 'record-a' }, { seen: [], paths: [] }),
  },
  draftRepository: {
    listDrafts: (m) => m.listDrafts('garden-a'),
    loadDraft: (m) => m.loadDraft('draft-a'),
    saveDraft: (m) => m.saveDraft('garden-a', { id: 'draft-a', title: 'Plan', document }, 'request-a'),
    deleteDraft: (m) => m.deleteDraft(draft, true),
    setDraftClosed: (m) => m.setDraftClosed(draft, true),
    loadDraftActivities: (m) => m.loadDraftActivities('draft-a'),
    loadGardenTurns: (m) => m.loadGardenTurns('garden-a'),
    saveDraftActivities: (m) => m.saveDraftActivities(draft, undefined, [], 'request-a'),
  },
  plannedActivityRepository: {
    loadOwnCompletedActivity: (m) =>
      m.loadOwnCompletedActivity('activity-a', { gardenId: 'garden-a', draftId: 'draft-a' }),
    loadOwnPlannedActivity: (m) => m.loadOwnPlannedActivity('activity-a', { gardenId: 'garden-a', draftId: 'draft-a' }),
    loadOwnPlannedTransplant: (m) =>
      m.loadOwnPlannedTransplant('activity-a', { gardenId: 'garden-a', draftId: 'draft-a' }),
  },
  bedRenameRepository: {
    renameBed: (m) => m.renameBed(layout, { bedId: 'bed-a', name: 'Salad bed' }, 'request-a'),
  },
  activityDeletionRepository: {
    deleteActivity: (m) => m.deleteActivity(activity),
  },
  completedActivityRepository: {
    splitPlanting: (m) =>
      m.splitPlanting(
        { id: 'activity-a', gardenId: 'garden-a', version: 2 },
        { positions: ['0:0:0'], title: 'Transplant', workItems: [] },
        'request-a',
      ),
    undoActivity: (m) => m.undoActivity({ id: 'activity-a', gardenId: 'garden-a', version: 2 }, 'request-a'),
  },
  recordCorrectionRepository: {
    saveRecord: (m) =>
      m.saveRecord(
        'garden-a',
        { id: 'record-b', version: 1, kind: 'layout' },
        { scene: document, details },
        'request-a',
      ),
    deleteRecord: (m) => m.deleteRecord('garden-a', 'record-a', 1, 'request-a'),
  },
  recordRepository: {
    recordFromRow: asksNothing,
    recordWithSceneFromRow: asksNothing,
    loadRecord: (m) => m.loadRecord('garden-a', 'record-a'),
    loadRecords: (m) => m.loadRecords('garden-a'),
  },
  recordingRepository: {
    recordPlantOutcome: (m) =>
      m.recordPlantOutcome(
        layout,
        {
          bedId: 'bed-a',
          title: 'Picked',
          outcome: { kind: 'picked', occurredOn: '2026-05-02', groups: [], notes: '' },
        },
        'request-a',
      ),
    recordDraft: (m) => m.recordDraft(source, details, { bedId: '', recordId: 'record-b', requestId: 'request-a' }),
  },
  recordedSeedbedRepository: {
    loadRecordedSeedbed: (m) => m.loadRecordedSeedbed('garden-a'),
    recordSeedbedAdjustment: (m) =>
      m.recordSeedbedAdjustment('garden-a', 'request-a', {
        kind: 'seedbed_loss',
        date: '2026-05-02',
        cropKey: 'leek',
        count: 1,
        title: 'Loss',
        notes: '',
      }),
  },
  photoRepository: {
    uploadGardenPhoto: (m) => m.uploadGardenPhoto({ gardenId: 'garden-a', photoId: 'photo-a' }, photo(), {}),
    uploadStagedPhoto: (m) => m.uploadStagedPhoto('garden-a/photo-a', photo(), async () => false),
    downloadPhoto: (m) => m.downloadPhoto('garden-a/photo-a'),
  },
};

// The functions a repository exports; those of an object such as supabaseAuth are named with it.
function exportedFunctions(module) {
  return Object.entries(module).flatMap(([name, value]) => {
    if (typeof value === 'function') return [name];
    if (!value || typeof value !== 'object') return [];
    return Object.keys(value)
      .filter((key) => typeof value[key] === 'function')
      .map((key) => `${name}.${key}`);
  });
}

function repositoryFiles(directory = join(root, 'src')) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((item) => {
    if (item.isDirectory()) return repositoryFiles(join(directory, item.name));
    return item.name.endsWith('Repository.ts') ? [basename(item.name, '.ts')] : [];
  });
}

test('every repository of src is in this table', () => {
  assert.deepEqual(Object.keys(repositories).sort(), repositoryFiles().sort(), 'repositories-modules.ts');
  assert.deepEqual(Object.keys(rows).sort(), repositoryFiles().sort(), 'the rows of this file');
});

test('every function a repository exports has a row', () => {
  for (const [name, module] of Object.entries(repositories))
    assert.deepEqual(Object.keys(rows[name] ?? {}).sort(), exportedFunctions(module).sort(), name);
});

// Calls one function while no answer comes, and returns what is wrong with how it failed.
async function problemOf(module, row) {
  const { call, signedIn = false } = typeof row === 'function' ? { call: row } : row;
  const { requests } = fakeSupabase(
    () => {
      throw new TypeError('Failed to fetch');
    },
    { signedIn },
  );
  let failure;
  try {
    await call(module);
    return 'it did not fail';
  } catch (error) {
    failure = error;
  }
  if (failure?.name !== 'DataError') return `it threw ${failure?.name ?? typeof failure}: ${failure?.message}`;
  if (failure.kind !== 'offline') return `its error is ${failure.kind}: ${failure.message}`;
  return requests.length ? null : 'it asked nothing';
}

for (const [name, functions] of Object.entries(rows)) {
  test(`${name}: a request that gets no answer fails as offline`, async () => {
    const problems = [];
    for (const [title, row] of Object.entries(functions)) {
      if (row === asksNothing) continue;
      const problem = await problemOf(repositories[name], row);
      if (problem) problems.push(`${title}: ${problem}`);
    }
    assert.deepEqual(problems, []);
  });
}
