/*
 * The stand-in for recordingRepository in the UI tests: recording a draft or a plant outcome adds
 * a record to the fixture's `historyEvents`, as the database would, and a refusal is the app's
 * own timeline error. Recording a whole draft also empties its planner rows in `draftActivities`.
 * `recordedLayout` is shared with the other timeline stand-ins.
 */

import type { DraftSource } from '@/domain/activities/gardenTimeline';
import { outcomeLayout } from '@/domain/records/plantOutcomes';
import type * as Real from '@/features/records/api/recordingRepository';
import { timelineTexts } from '@/features/records/api/timelineErrors';

import { wordedBy } from './failures';
import { answer, clone, fixture, passGate, standsInFor } from './fixture';
import type { FixtureEvent } from './fixture';

// A failure as the real repository throws it.
const timelineFailure = wordedBy(timelineTexts);

/** The latest record of a garden on or before `date`. */
export function recordedLayout(gardenId: string, date: string): FixtureEvent | undefined {
  return (fixture().historyEvents ?? [])
    .filter((event) => event.gardenId === gardenId && event.date <= date && !event.deleted)
    .sort((a, b) => a.date.localeCompare(b.date) || a.order - b.order)
    .at(-1);
}

/** Adds `event` to the records and returns a copy. */
export function addRecord(event: FixtureEvent): FixtureEvent {
  const data = fixture();
  data.historyEvents = [...(data.historyEvents ?? []), event];
  return clone(event);
}

export const recordPlantOutcome: typeof Real.recordPlantOutcome = async (layout, { bedId, outcome, title }, id) => {
  const data = fixture();
  await passGate(data.outcomeSave, timelineFailure);
  // The database replays a request it knows: the record has the request's id.
  const replayed = data.historyEvents?.find((event) => event.id === id);
  if (replayed) return clone(replayed);
  const document = clone(layout.document);
  const bed = document.beds.find((item) => item.id === bedId);
  if (!bed) throw timelineFailure({ code: '22023' });
  const placed = outcomeLayout(bed, outcome.areaId);
  if (!placed) throw timelineFailure({ code: '22023' });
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
  const date = new Date().toLocaleDateString('sv-SE');
  const record = addRecord({
    id,
    title,
    document,
    date,
    bedId,
    notes: outcome.notes ?? '',
    gardenId: layout.gardenId,
    kind: 'bed',
    status: 'completed',
    order: (data.historyEvents?.length ?? 0) + 1,
    eventVersion: 1,
    sourceVersion: 1,
    recordedAt: date,
    actorId: null,
    plantOutcome: { areaId: outcome.areaId, kind: outcome.kind, occurredOn: outcome.occurredOn, groups },
  });
  answer('saveOutcome', timelineFailure);
  return record;
};

export const recordDraft: typeof Real.recordDraft = async (source, details, { bedId, recordId: id }) => {
  const data = fixture();
  const composters = recordedLayout(source.garden.id, details.date)?.document.composters;
  const record = addRecord({
    id,
    gardenId: source.garden.id,
    kind: bedId ? 'bed' : 'layout',
    bedId: bedId || undefined,
    status: 'completed',
    order: (data.historyEvents?.length ?? 0) + 1,
    sourceVersion: source.version,
    sourceDraftId: source.draftId,
    sourceDraftVersion: source.version,
    eventVersion: 1,
    recordedAt: '2026-11-24',
    ...details,
    document: clone({
      name: source.garden.name,
      dimensions: source.garden.dimensions,
      beds: source.garden.beds,
      ...(composters ? { composters } : {}),
    }),
  } as FixtureEvent);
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
  (fixture().historyEvents ?? []).some(
    (event) =>
      event.gardenId === source.garden.id &&
      event.sourceDraftId === source.draftId &&
      event.sourceDraftVersion === source.version &&
      event.kind === 'layout' &&
      !event.plannedDate &&
      !event.deleted,
  );

standsInFor<typeof Real>({ recordPlantOutcome, recordDraft });
