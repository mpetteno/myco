/*
 * The stand-in for recordingRepository in the UI tests: recording a draft or a plant outcome adds
 * a record to the fixture's `records`, as the database would, and a refusal is the app's
 * own activity error. Recording a whole draft also empties its planner rows in `draftActivities`.
 * `recordedLayout` is shared with the other stand-ins of records and activities.
 */

import type { DraftSource } from '@/domain/activities/drafts';
import { outcomeLayout } from '@/domain/records/plantOutcomes';
import { activityTexts } from '@/features/records/api/activityErrors';
import type * as Real from '@/features/records/api/recordingRepository';

import { wordedBy } from './failures';
import { answer, clone, fixture, passGate, standsInFor } from './fixture';
import type { FixtureRecord } from './fixture';
import { keepWorkPhotos } from './workPhotoRepository';

// A failure as the real repository throws it.
const activityFailure = wordedBy(activityTexts);

/** The latest record of a garden on or before `date`. */
export function recordedLayout(gardenId: string, date: string): FixtureRecord | undefined {
  return (fixture().records ?? [])
    .filter((record) => record.gardenId === gardenId && record.date <= date && !record.deleted)
    .sort((a, b) => a.date.localeCompare(b.date) || a.order - b.order)
    .at(-1);
}

/** Adds `record` to the records and returns a copy. */
export function addRecord(record: FixtureRecord): FixtureRecord {
  const data = fixture();
  data.records = [...(data.records ?? []), record];
  return clone(record);
}

export const recordPlantOutcome: typeof Real.recordPlantOutcome = async (layout, { bedId, outcome, title }, id) => {
  const data = fixture();
  await passGate(data.outcomeSave, activityFailure);
  // The database replays a request it knows: the record has the request's id.
  const replayed = data.records?.find((record) => record.id === id);
  if (replayed) return clone(replayed);
  const scene = clone(layout.scene);
  const bed = scene.beds.find((item) => item.id === bedId);
  if (!bed) throw activityFailure({ code: '22023' });
  const placed = outcomeLayout(bed, outcome.areaId);
  if (!placed) throw activityFailure({ code: '22023' });
  const { points } = placed;
  const selected = new Set(outcome.groups.flatMap((group) => group.positions));
  const groups = outcome.groups.map((group) => ({
    crop: points.find((point) => group.positions.includes(point.positionId))!.crop,
    count: group.positions.length,
    weightGrams: group.weightGrams,
  }));
  const area = bed.areaPlan?.areas.find((item) => item.id === outcome.areaId) as { occupiedPlantPositions?: string[] };
  if (outcome.kind !== 'picked')
    area.occupiedPlantPositions = points
      .filter((point) => !selected.has(point.positionId))
      .map((point) => point.positionId);
  const record = addRecord({
    id,
    title,
    scene,
    // Its own day, or the day of the layout it follows when that is later.
    date: outcome.occurredOn > layout.date ? outcome.occurredOn : layout.date,
    bedId,
    notes: outcome.notes ?? '',
    gardenId: layout.gardenId,
    kind: 'bed',
    status: 'completed',
    order: (data.records?.length ?? 0) + 1,
    version: 1,
    sourceVersion: 1,
    recordedAt: new Date().toLocaleDateString('sv-SE'),
    actorId: null,
    plantOutcome: { areaId: outcome.areaId, kind: outcome.kind, occurredOn: outcome.occurredOn, groups },
  });
  keepWorkPhotos(id, outcome.photoPaths);
  answer('saveOutcome', activityFailure);
  return record;
};

export const recordDraft: typeof Real.recordDraft = async (
  source,
  { photoPaths, ...details },
  { bedId, recordId: id },
) => {
  const data = fixture();
  const composters = recordedLayout(source.garden.id, details.date)?.scene.composters;
  const record = addRecord({
    id,
    gardenId: source.garden.id,
    kind: bedId ? 'bed' : 'layout',
    bedId: bedId || undefined,
    status: 'completed',
    order: (data.records?.length ?? 0) + 1,
    sourceVersion: source.version,
    sourceDraftId: source.draftId,
    sourceDraftVersion: source.version,
    version: 1,
    recordedAt: '2026-11-24',
    ...details,
    scene: clone({
      name: source.garden.name,
      dimensions: source.garden.dimensions,
      beds: source.garden.beds,
      ...(composters ? { composters } : {}),
    }),
  } as FixtureRecord);
  keepWorkPhotos(id, photoPaths);
  // Recorded as a whole, the draft is settled: its planner list is emptied, one version on.
  const list = source.draftId && !bedId ? data.draftActivities?.[source.draftId] : undefined;
  if (source.draftId && list?.rows.length)
    data.draftActivities = {
      ...data.draftActivities,
      [source.draftId]: { version: (list.version ?? 0) + 1, rows: [] },
    };
  return record;
};

/**
 * Whether this draft version is recorded, as the review says; the stand-ins of activityRepository and
 * draftRepository ask it.
 */
export const isDraftVersionRecorded = async (
  source: Pick<DraftSource, 'draftId' | 'version'> & { readonly garden: Pick<DraftSource['garden'], 'id'> },
) =>
  !!source.draftId &&
  (fixture().records ?? []).some(
    (record) =>
      record.gardenId === source.garden.id &&
      record.sourceDraftId === source.draftId &&
      record.sourceDraftVersion === source.version &&
      record.kind === 'layout' &&
      !record.plannedDate &&
      !record.deleted,
  );

standsInFor<typeof Real>({ recordPlantOutcome, recordDraft });
