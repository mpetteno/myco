/*
 * The data every repository stand-in reads and writes: one object a UI test puts in
 * `globalThis.__fixture` before it renders. Each key is listed here with what reads it, so a
 * test fills a known shape and a stand-in reads nothing undeclared. A key left out means
 * "none" (no gardens, no drafts, no failure). A gate is awaited before a stand-in answers, so a
 * test can hold a request open or make it fail. A save the test makes lose its answer is
 * written, then fails as with no connection; sent again with the same request id, it is
 * answered with what was written, as the database replays a request it knows: the last request
 * that wrote the row, with the same content (`replayed`).
 */

import type { Activity } from '@/domain/activities/activities';
import type { GardenDraft } from '@/domain/activities/drafts';
import type { CareMark } from '@/domain/calendar/careMarks';
import type { PlantCatalogue } from '@/domain/catalogue/catalogue';
import type { CatalogueTranslations } from '@/domain/catalogue/catalogueTranslation';
import type { MulchCatalogue } from '@/domain/catalogue/mulchCatalogue';
import type { ProductCatalogue } from '@/domain/catalogue/productCatalogue';
import type { ReferenceTables } from '@/domain/catalogue/referenceTables';
import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import type { CatalogueIds } from '@/domain/gardens/gardenTransfer';
import type { Bed } from '@/domain/layout/bed';
import type { Note } from '@/domain/notes/notes';
import type { RecordWithScene } from '@/domain/records/records';
import type { SeedbedEvent } from '@/domain/seedbed/recordedSeedbed';
import type { FeedSubscription } from '@/features/calendar/types/calendarFeed';
import type * as SeedMixtures from '@/features/catalogue/seed-mixtures/api/seedMixtureRepository';
import type { ComposterReading } from '@/features/composters/types/composterReadings';
import type * as Gardens from '@/features/gardens/api/gardenRepository';
import type { ExportedGarden } from '@/features/gardens/api/gardenTransferRepository';
import type * as Activities from '@/features/records/api/activityRepository';
import type { SavedDraftActivities } from '@/features/records/api/draftRepository';
import type { Mutable } from '@/shared/types/mutable';

/** Awaited before a stand-in answers; a gate that throws makes the request fail. */
export type Gate = () => unknown;

/** The saves whose answer a test can lose (`losing` in fixtureBuilders.ts). */
export type LosableRequest =
  | 'addActivity'
  | 'recordCompletion'
  | 'saveAmendments'
  | 'saveBedName'
  | 'saveCatalogueEntry'
  | 'saveCorrection'
  | 'saveCrop'
  | 'saveFillReading'
  | 'saveNote'
  | 'saveOutcome'
  | 'saveSeedbedAdjustment'
  | 'splitPlanting'
  | 'undoActivity';

/** A saved garden as `loadGarden` returns it. */
export type FixtureGarden = Awaited<ReturnType<typeof Gardens.loadGarden>>;

/** A record, with the fields the database keeps about the draft it came from. */
export type FixtureRecord = Mutable<RecordWithScene> & {
  deleted?: boolean;
  sourceVersion?: number;
  sourceDraftId?: string;
  sourceDraftVersion?: number;
};

export type FixtureActivity = Mutable<Activity>;

/** A catalogue write: the table, or `crop_editor`, and what was sent. */
export type FixtureWrite = { readonly table: string } & Record<string, unknown>;

export type StandInFixture = {
  // Gardens (gardenRepository).
  /** What `listGardens` returns. */
  gardens?: Awaited<ReturnType<typeof Gardens.listGardens>>;
  /** Answers `listGardens` instead of `gardens` while set, so a test can hold the list. */
  gardenListGate?: Promise<Awaited<ReturnType<typeof Gardens.listGardens>>>;
  /** What `loadGarden` returns for any id. */
  currentGarden?: FixtureGarden;
  /** Without `currentGarden`, `loadGarden` returns this document as a saved garden. */
  historyDocument?: GardenDocument;
  /** `loadGarden` of this id is refused: the person lost access. Other ids are found in `gardens`. */
  deniedGardenId?: string;
  /** Every garden `deleteGarden` was asked to delete. */
  gardenDeletions?: FixtureGarden[];
  gardenDelete?: Gate;
  /** Held or refused before `saveGardenName` answers. */
  gardenRename?: Gate;
  /** The beds of the garden as recorded today, for the garden page on its own; none are recorded without it. */
  recordedBeds?: Bed[];
  /** The regions `loadCoveredRegions` leaves out: none, so every supported region is covered. */
  uncoveredRegions?: string[];

  // A garden's file (gardenTransferRepository).
  /** What an export writes: `{}` with no photo left out unless given. */
  gardenExport?: ExportedGarden;
  /** Held or refused before an export answers. */
  gardenExportWait?: Gate;
  /** The id of every garden exported. */
  gardenExports?: string[];
  /** Held or refused before an import answers. */
  gardenImportWait?: Gate;
  /** Every import asked for: the id of the new garden, and the name in the file. */
  gardenImports?: { id: string; name: string }[];
  /** The entries the catalogue has, by kind; none when left out. */
  catalogueIds?: Partial<Record<keyof CatalogueIds, readonly string[]>>;

  // The catalogue (catalogueRepository, referenceRepository, productRepository,
  // mulchCatalogueRepository, seedMixtureRepository, translationRepository,
  // catalogueRemovalRepository, cropEditorRepository, familyRepository, cataloguePhotoRepository). Each catalogue
  // is written as a screen reads it.
  /** The person administers the catalogue; false when left out. */
  catalogueAdmin?: boolean;
  catalogue?: PlantCatalogue;
  catalogueLoadError?: boolean;
  /** Holds each read of the plant catalogue until it resolves. */
  catalogueLoadWait?: Gate;
  /** The reference tables; the plant catalogue they describe is `catalogue`. */
  references?: ReferenceTables;
  /** Answers `loadReferenceTables` instead of `references`. */
  referenceLoad?: () => unknown;
  referenceLoadError?: boolean;
  /** `isCatalogueAdmin` fails as with no connection. */
  adminCheckError?: boolean;
  /** Holds each read of the administrator flag until it resolves. */
  adminCheckWait?: Gate;
  productCatalogue?: ProductCatalogue;
  productLoadError?: boolean;
  /** Holds each read of the product catalogue until it resolves. */
  productLoadWait?: Gate;
  /** The saved materials and the categories; the living mulch choices come from `catalogue`. */
  mulchCatalogue?: MulchCatalogue;
  mulchLoadError?: boolean;
  seedMixtures?: Awaited<ReturnType<typeof SeedMixtures.loadSeedMixtures>>;
  mixtureLoadError?: boolean;
  /** The entries and their translations; none when left out. */
  translations?: CatalogueTranslations;
  /** The name of every catalogue read a stand-in answered, in order: `plants`, `reference`, … */
  reads?: string[];
  /** Catalogue writes are allowed only when this list exists; each one is added to it. */
  writes?: FixtureWrite[];
  /** The database code a catalogue save is refused with. */
  saveError?: string | null;
  /** The database code a save of translations alone is refused with. */
  translationError?: string | null;
  /** The code the next crop save is refused with before anything is looked at, as by a time limit. */
  refusedOnce?: string;
  saveWait?: Gate;
  afterCropSave?: (draft: unknown) => void;
  afterMixtureSave?: () => void;
  /** Every catalogue removal asked for. */
  removals?: Record<string, unknown>[];
  /** The database code a removal is refused with. */
  removalError?: string | null;
  removalWait?: Gate;
  /** Every catalogue photo staged. */
  photos?: { id: string; type: string }[];

  // Drafts, activities, records and the seedbed (draftRepository, activityRepository,
  // completedActivityRepository, recordingRepository, recordedSeedbedRepository, composterRepository,
  // taskRepository, recordRepository, recordCorrectionRepository, bedRenameRepository).
  drafts?: Mutable<GardenDraft>[];
  draftListLoad?: Gate;
  /** The reads of the draft list (`listDrafts`), counted by the stand-in. */
  draftListReads?: number;
  /** The reads of the turns of the garden's drafts (`loadGardenTurns`), counted by the stand-in. */
  gardenTurnsReads?: number;
  /** The creator labels are missing from the draft list, as when their request fails. */
  draftLabelsMissing?: boolean;
  draftSave?: Gate;
  draftWrites?: Record<string, unknown>[];
  /** The planner's rows of each draft, by draft id. */
  draftActivities?: Record<string, SavedDraftActivities>;
  activities?: FixtureActivity[];
  timelineLoad?: Gate;
  /** Holds or fails the read of one activity (`loadActivity`). */
  activityLoad?: Gate;
  /** The reads of the work (`loadGardensWork`), counted by the stand-in. */
  workReads?: number;
  planSave?: Gate;
  /** Holds or fails each read of a draft's review (`reviewDraftActivities`). */
  reviewRead?: Gate;
  /** How many times a draft's review was read. */
  reviewReads?: number;
  planWrites?: Record<string, unknown>[];
  /** The request id of every schedule asked for, refused or not, recording included. */
  scheduleRequests?: string[];
  /** What `reviewDraftActivities` proposes, or a function of the draft. */
  activityProposals?: Activities.ReviewedDraft['review']['proposals'] | ((source: unknown) => unknown);
  reviseWrites?: Record<string, unknown>[];
  addWrites?: Record<string, unknown>[];
  amendmentWrites?: Record<string, unknown>[];
  addSave?: Gate;
  reviseSave?: Gate;
  unplanSave?: Gate;
  undoSave?: Gate;
  deleteSave?: Gate;
  undoWrites?: Record<string, unknown>[];
  splitSave?: Gate;
  splitWrites?: Record<string, unknown>[];
  /** Awaited by a save of a draft's planner rows. */
  planRowsSave?: Gate;
  unplanResponse?: Gate;
  completionSave?: Gate;
  completionWrites?: Record<string, unknown>[];
  /** The activity each recording request scheduled, kept as the database keeps its receipt. */
  recordReceipts?: Record<string, string>;
  records?: FixtureRecord[];
  historyLoad?: (id: string) => unknown;
  suggestionHistoryLoad?: () => unknown;
  suggestionReads?: number;
  /** The reads of one record (`loadRecord`), counted by the stand-in. */
  recordReads?: number;
  recordEdits?: Record<string, unknown>[];
  /** Every new name asked for a bed, with the record it was asked on. */
  bedRenames?: Record<string, unknown>[];
  historyDeletes?: Record<string, unknown>[];
  historyDelete?: Gate;
  outcomeSave?: Gate;
  seedbedEvents?: (Mutable<SeedbedEvent> & { gardenId?: string })[];
  seedbedLoad?: Gate;
  /** The reads of the seedbed (`loadRecordedSeedbed`), counted by the stand-in. */
  seedbedReads?: number;
  adjustmentSave?: Gate;
  fillReadings?: (ComposterReading & { gardenId: string; composterId: string })[];
  /** How many times a composter's fill readings were read. */
  fillReads?: number;
  /** How many fill readings a page holds; 20 unless given. */
  fillPageSize?: number;
  /** Gates the read of a page of fill readings. */
  fillLoad?: Gate;
  fillWrites?: Record<string, unknown>[];
  fillSave?: Gate;

  // The layout editor mounted by the test harness (tests/support/garden-page.tsx).
  /** Every garden document the editor saved. */
  saves?: GardenDocument[];
  /** Awaited after each editor save is logged. */
  save?: Gate;
  /** Set to refuse every editor save from then on as a conflict: the garden changed elsewhere. */
  gardenConflict?: boolean;

  // The calendar subscription (calendarSyncRepository).
  /** The garden's feed: what a load answers, replaced by what each change answers. Null when there is none. */
  calendarSubscription?: FeedSubscription | null;
  /** Every request sent to the calendar-sync function. */
  calendarSyncRequests?: Record<string, unknown>[];
  calendarSyncGate?: Gate;

  // Care put aside (careMarkRepository).
  /** The care the gardens put aside: what a load answers, changed by each mark and unmark. */
  careMarks?: CareMark[];
  /** Every mark and unmark sent. */
  careMarkRequests?: Record<string, unknown>[];
  careMarkGate?: Gate;

  // Notes (noteRepository, preparePhoto, photoRepository).
  notes?: Note[];
  /** Notes per page, newest first, as the database pages them. Unset, every note comes in one page. */
  notesPageSize?: number;
  /** Gates the read of a page of notes. */
  notesLoad?: Gate;
  noteQueries?: Record<string, unknown>[];
  noteWrites?: Record<string, unknown>[];
  noteDelete?: Gate;
  /** The photos of each work done, by the id of its activity or record (workPhotoRepository). */
  workPhotos?: Record<string, readonly string[]>;
  workPhotosLoad?: Gate;
  workPhotoSave?: Gate;
  /** Every change of the photos of work recorded earlier. */
  workPhotoWrites?: Record<string, unknown>[];
  photoUpload?: (file: File) => unknown;
  photoDownloads?: number;

  /** The saves whose next answer is lost, once each, after they were written. */
  lostAnswers?: LosableRequest[];
  /** The last request that wrote each row, by `replayed`'s row name, with its content. */
  lastRequests?: Record<string, { readonly requestId: string; readonly content: string }>;
};

/** The fixture of the running test. Fails when the test set none. */
export function fixture(): StandInFixture {
  const value = fixtureIfSet();
  if (!value) throw new Error('No stand-in fixture: set globalThis.__fixture before rendering');
  return value;
}

/** The fixture of the running test, or nothing: for a read every screen makes, which a test may leave unanswered. */
export const fixtureIfSet = (): StandInFixture | undefined => (globalThis as { __fixture?: StandInFixture }).__fixture;

/** Notes a catalogue read by the name of its query, when the test set a fixture. */
export function noteRead(name: string): void {
  const data = fixtureIfSet();
  if (data) (data.reads ??= []).push(name);
}

/** A copy, so the screen never holds the fixture's own objects. */
export const clone = <T>(value: T): T => structuredClone(value);

/** What a request returns when the device is offline: no database code. */
export const offline = { message: 'TypeError: Failed to fetch', code: '' };

/** The database refusal with `code`, as Supabase reports it. */
export const refusal = (code: string): { message: string; code: string } => ({ message: 'Refused', code });

/** Adds `entry` to the list at `key`, making the list when there is none. */
export function logTo<K extends keyof StandInFixture>(
  key: K,
  entry: NonNullable<StandInFixture[K]> extends (infer T)[] ? T : never,
): void {
  const data = fixture();
  const list = (data[key] ??= [] as never) as unknown[];
  list.push(entry);
}

/**
 * Records a catalogue write once the save may go ahead: after `saveWait`, refused with
 * `saveError` through the repository's own error mapping, and only when the fixture keeps a
 * `writes` list (a screen that should not write fails loudly).
 */
export async function catalogueWrite(write: FixtureWrite, mapError: (problem: unknown) => unknown): Promise<void> {
  const data = fixture();
  await passGate(data.saveWait, mapError);
  if (data.saveError) throw mapError(refusal(data.saveError));
  if (!data.writes) throw new Error(`No catalogue write is expected by this fixture: ${write.table}`);
  data.writes.push(write);
}

/**
 * What a new catalogue entry is written over, as the database takes it: the entry `created`
 * names when an earlier press of the form wrote it and it is still at its first version (the
 * insert is refused as a duplicate and this press updates that row); one changed since is
 * refused with `changed`. A name another entry has, case and spaces aside, is refused as a
 * duplicate (23505) through the repository's `mapError`. Undefined: write a new entry.
 */
export function createdBefore<Entry extends { readonly id: string; readonly name: string; readonly version: number }>(
  entries: readonly Entry[],
  { created, name }: { readonly created: string | undefined; readonly name: string },
  { mapError, changed }: { readonly mapError: (problem: unknown) => unknown; readonly changed: () => unknown },
): Entry | undefined {
  const written = created === undefined ? undefined : entries.find((entry) => entry.id === created);
  if (written && written.version !== 1) throw changed();
  const named = (value: string) => value.trim().toLocaleLowerCase();
  const others = entries.filter((entry) => entry !== written);
  if (others.some((entry) => named(entry.name) === named(name))) throw mapError(refusal('23505'));
  return written;
}

/** The id and version a save returns: the current entry's, one version on, or `id` for a new one. */
export const savedRevision = (
  current: { readonly id: string; readonly version: number } | undefined,
  id: string,
): { id: string; version: number } => ({ id: current?.id ?? id, version: (current?.version ?? 0) + 1 });

/**
 * Whether `requestId` is the last request that wrote `row`, as the database's `private.replayed`
 * asks before any other check: with the same `content` it is a replay, answered with what was
 * written; with other content it is refused as a request already used (22023), through the
 * repository's `mapError`. A request that was refused wrote nothing, so it is never replayed.
 */
export function replayed(
  row: string,
  requestId: string,
  content: unknown,
  mapError: (problem: unknown) => unknown,
): boolean {
  const last = fixture().lastRequests?.[row];
  if (last?.requestId !== requestId) return false;
  if (last.content !== JSON.stringify(content)) throw mapError(refusal('22023'));
  return true;
}

/** Records `requestId` as the last request that wrote `row`, with its content. */
export function wroteRow(row: string, requestId: string, content: unknown): void {
  const data = fixture();
  data.lastRequests = { ...data.lastRequests, [row]: { requestId, content: JSON.stringify(content) } };
}

/**
 * Ends a save that was written: when the test made `request` lose its answer, the answer is
 * lost this once, as with no connection, through the repository's `mapError`.
 */
export function answer(request: LosableRequest, mapError: (problem: unknown) => unknown): void {
  const data = fixture();
  const lost = data.lostAnswers ?? [];
  const at = lost.indexOf(request);
  if (at < 0) return;
  data.lostAnswers = lost.filter((_, index) => index !== at);
  throw mapError(offline);
}

/** Awaits `gate`; a failure comes out as the repository would throw it, through `mapError`. */
export async function passGate(gate: Gate | undefined, mapError: (problem: unknown) => unknown): Promise<void> {
  try {
    await gate?.();
  } catch (problem) {
    throw mapError(problem);
  }
}

/**
 * Returns `exports` unchanged. A stand-in ends by passing it all its exports with the real module
 * as `Module`, so a missing, extra or retyped export fails the type check.
 */
export const standsInFor = <Module>(exports: Module): Module => exports;
