/*
 * One builder for the fixture of each screen the UI tests mount. A builder lists the keys its
 * screen's stand-ins read, refuses any other key (so a misspelt key fails the test instead of
 * being ignored), and adds `failing(request)`, which makes one backend request fail, and
 * `losing(request)`, which makes the next answer to a save lost after it was written. The
 * harnesses put what a builder returns in `globalThis.__fixture`; the keys are described in
 * fixture.ts.
 */

import type { Gate, LosableRequest, StandInFixture } from './fixture.ts';
import { offline } from './fixture.ts';

// The keys of each group of stand-ins, as fixture.ts groups them.
const gardenKeys = [
  'gardens',
  'gardenListGate',
  'currentGarden',
  'historyDocument',
  'deniedGardenId',
  'gardenDeletions',
  'gardenDelete',
  'gardenRename',
  'uncoveredRegions',
  'gardenExport',
  'gardenExportWait',
  'gardenExports',
  'gardenImportWait',
  'gardenImports',
  'catalogueIds',
] as const satisfies readonly (keyof StandInFixture)[];

const catalogueKeys = [
  'catalogueAdmin',
  'catalogue',
  'catalogueLoadError',
  'catalogueLoadWait',
  'photoDownloads',
  'references',
  'referenceLoad',
  'referenceLoadError',
  'adminCheckError',
  'adminCheckWait',
  'productCatalogue',
  'productLoadError',
  'productLoadWait',
  'mulchCatalogue',
  'mulchLoadError',
  'seedMixtures',
  'mixtureLoadError',
  'translations',
  'reads',
  'writes',
  'saveError',
  'saveWait',
  'afterCropSave',
  'afterMixtureSave',
  'removals',
  'removalError',
  'removalWait',
  'photos',
] as const satisfies readonly (keyof StandInFixture)[];

const recordKeys = [
  'drafts',
  'draftListLoad',
  'draftLabelsMissing',
  'draftSave',
  'draftWrites',
  'draftActivities',
  'activities',
  'timelineLoad',
  'activityLoad',
  'workReads',
  'draftListReads',
  'gardenTurnsReads',
  'planSave',
  'reviewRead',
  'reviewReads',
  'planWrites',
  'scheduleRequests',
  'activityProposals',
  'reviseWrites',
  'addSave',
  'reviseSave',
  'unplanSave',
  'undoSave',
  'deleteSave',
  'undoWrites',
  'splitSave',
  'splitWrites',
  'planRowsSave',
  'unplanResponse',
  'completionSave',
  'completionWrites',
  'records',
  'historyLoad',
  'suggestionHistoryLoad',
  'suggestionReads',
  'recordReads',
  'recordEdits',
  'historyDeletes',
  'historyDelete',
  'outcomeSave',
  'seedbedEvents',
  'seedbedLoad',
  'seedbedReads',
  'adjustmentSave',
  'fillReadings',
  'fillReads',
  'fillPageSize',
  'fillLoad',
  'fillWrites',
  'fillSave',
] as const satisfies readonly (keyof StandInFixture)[];

const editorKeys = ['recordedBeds', 'saves', 'save'] as const satisfies readonly (keyof StandInFixture)[];

const noteKeys = [
  'notes',
  'notesPageSize',
  'notesLoad',
  'noteQueries',
  'noteWrites',
  'noteDelete',
  'photoUpload',
  'workPhotos',
  'workPhotosLoad',
  'workPhotoSave',
  'workPhotoWrites',
  'photoDownloads',
] as const satisfies readonly (keyof StandInFixture)[];

const calendarSyncKeys = [
  'calendarSubscription',
  'calendarSyncRequests',
  'calendarSyncGate',
] as const satisfies readonly (keyof StandInFixture)[];

const careMarkKeys = [
  'careMarks',
  'careMarkRequests',
  'careMarkGate',
] as const satisfies readonly (keyof StandInFixture)[];

// The suggestions a bed editor asks for read the records and the history.
const suggestionKeys = [
  'records',
  'suggestionHistoryLoad',
  'suggestionReads',
] as const satisfies readonly (keyof StandInFixture)[];

// The requests a test can make fail, and the gate of fixture.ts each one awaits.
const requestGates = {
  deleteGarden: 'gardenDelete',
  saveGardenName: 'gardenRename',
  loadDrafts: 'draftListLoad',
  saveDraft: 'draftSave',
  loadTimeline: 'timelineLoad',
  loadActivity: 'activityLoad',
  reviewDraft: 'reviewRead',
  savePlan: 'planSave',
  unplan: 'unplanSave',
  undo: 'undoSave',
  deleteActivity: 'deleteSave',
  split: 'splitSave',
  savePlanRows: 'planRowsSave',
  reviseTransplant: 'reviseSave',
  recordCompletion: 'completionSave',
  saveOutcome: 'outcomeSave',
  loadSeedbed: 'seedbedLoad',
  saveSeedbedAdjustment: 'adjustmentSave',
  deleteRecord: 'historyDelete',
  saveFillReading: 'fillSave',
  loadComposterReadings: 'fillLoad',
  listNotes: 'notesLoad',
  deleteNote: 'noteDelete',
  syncCalendar: 'calendarSyncGate',
  markCare: 'careMarkGate',
  saveGarden: 'save',
} as const satisfies Record<string, GateKey>;

/** A request `failing` knows. */
export type FixtureRequest = keyof typeof requestGates;

/** A fixture as a builder returns it: the values given, and `failing`. */
export type Fixture<Values> = Values & {
  /** Makes `request` fail with `problem`, by default as with no connection. Returns the same fixture. */
  failing(request: FixtureRequest, problem?: unknown): Fixture<Values>;
  /** Makes the next answer to `request` lost once it was written, as with no connection. Returns the same fixture. */
  losing(request: LosableRequest): Fixture<Values>;
};

/** What the catalogue harness's own stand-ins read: the gardens store and the garden page's mounts. */
export type CatalogueScreenExtras = { store?: unknown; mounts?: number };

/** The fixture of the garden workspace (tests/support/ui/workspace.mjs). */
export const workspaceFixture = builder('workspaceFixture', [
  ...gardenKeys,
  ...catalogueKeys,
  ...recordKeys,
  ...noteKeys,
  ...calendarSyncKeys,
  ...careMarkKeys,
]);

/** The fixture of the layout editor and the bed editor (tests/support/ui/layout-editor.mjs). */
export const layoutEditorFixture = builder('layoutEditorFixture', [
  ...gardenKeys,
  ...catalogueKeys,
  ...suggestionKeys,
  ...editorKeys,
]);

/** The fixture of the catalogue page and its panels, in the gardens shell (tests/support/ui/catalogue.mjs). */
export const catalogueFixture = builder<Pick<StandInFixture, CatalogueKey> & CatalogueScreenExtras>(
  'catalogueFixture',
  [...gardenKeys, ...catalogueKeys, 'store', 'mounts'],
);

/** The fixture of the gardens list (useGardens) on its own. */
export const gardensFixture = builder('gardensFixture', gardenKeys);

type GateKey = {
  [Key in keyof StandInFixture]-?: NonNullable<StandInFixture[Key]> extends Gate ? Key : never;
}[keyof StandInFixture];

type CatalogueKey = (typeof gardenKeys)[number] | (typeof catalogueKeys)[number];

// A builder that accepts `keys` only. It returns the object it was given, so a getter in it stays live.
function builder<Values extends object = StandInFixture>(name: string, keys: readonly string[]) {
  const known = new Set(keys);
  return (values: Values = {} as Values): Fixture<Values> => {
    const unknown = Object.keys(values).filter((key) => !known.has(key));
    if (unknown.length) throw new Error(`${name} does not know ${unknown.join(', ')}`);
    const fixture = values as Fixture<Values>;
    Object.defineProperty(fixture, 'failing', {
      configurable: true,
      enumerable: false,
      value(request: FixtureRequest, problem: unknown = offline) {
        return Object.assign(fixture, {
          [requestGates[request]]: async () => {
            throw problem;
          },
        });
      },
    });
    Object.defineProperty(fixture, 'losing', {
      configurable: true,
      enumerable: false,
      value(request: LosableRequest) {
        const lost = (fixture as { lostAnswers?: LosableRequest[] }).lostAnswers ?? [];
        return Object.assign(fixture, { lostAnswers: [...lost, request] });
      },
    });
    return fixture;
  };
}
