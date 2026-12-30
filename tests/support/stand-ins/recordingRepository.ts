/*
 * The stand-in for recordingRepository in the UI tests: recording a draft or a plant outcome adds
 * a record to the fixture's `records`, as the database would, and a refusal is the app's
 * own activity error. Recording a whole draft also empties its planner rows in `draftActivities`.
 * The open drafts follow a harvest as they do in the database: the places it frees are empty in
 * them too, each one version on.
 * `recordedLayout` is shared with the other stand-ins of records and activities.
 */

import type { DraftSource } from '@/domain/activities/drafts';
import type { PatternRowArea, PlanArea } from '@/domain/layout/areaPlan';
import { previewPlan } from '@/domain/layout/planPreview';
import type { PatternPoint } from '@/domain/layout/planPreviewRows';
import { outcomeTakes } from '@/domain/records/plantOutcomes';
import type { PlantOutcomeGroupInput, PlantOutcomeKind } from '@/domain/records/plantOutcomes';
import type { PlantPosition } from '@/features/layout-editor/planting/utils/plantSelection';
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
  const { points } = previewPlan(bed.areaPlan, bed);
  const isPicked = ({ areaId, positionId }: PlantPosition, { areas }: Pick<PlantOutcomeGroupInput, 'areas'>) =>
    areas.some((area) => area.areaId === areaId && area.positions.includes(positionId));
  const groups = outcome.groups.map((group) => {
    const crop = points.find((point) => isPicked(point, group))?.crop;
    if (!crop) throw activityFailure({ code: '22023' });
    const areas = group.areas.map(({ areaId, positions }) => ({ areaId, count: positions.length }));
    return { crop, count: areas.reduce((sum, { count }) => sum + count, 0), weightGrams: group.weightGrams, areas };
  });
  const taken = points.filter((point) => outcome.groups.some((group) => isPicked(point, group)));
  // Only a living plant has an outcome, and a harvest also takes one at the end of its cycle.
  if (taken.some((point) => !outcomeTakes(outcome.kind, point.state))) throw activityFailure({ code: '22023' });
  for (const area of outcome.kind === 'picked' ? [] : (bed.areaPlan?.areas ?? [])) {
    const here = taken.filter((point) => point.areaId === area.id).map((point) => point.positionId);
    if (here.length) Object.assign(area, afterOutcome(area, outcome.kind, here, points));
  }
  if (outcome.kind === 'harvested') draftsFollow(layout.gardenId, bedId, taken);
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
    order: (data.records?.length ?? 0) + 1,
    version: 1,
    sourceVersion: 1,
    recordedAt: new Date().toLocaleDateString('sv-SE'),
    actorId: null,
    plantOutcome: { kind: outcome.kind, occurredOn: outcome.occurredOn, groups },
  });
  keepWorkPhotos(id, outcome.photoPaths);
  answer('saveOutcome', activityFailure);
  return record;
};

// What an outcome leaves of a row area: a harvest frees the places, a dead plant and one at the end of
// its cycle stay where they are, marked.
function afterOutcome(
  area: PlanArea,
  kind: PlantOutcomeKind,
  taken: readonly string[],
  points: readonly PatternPoint[],
): Partial<PatternRowArea> {
  const marks = { ...(area.kind === 'rows' ? area.spentPlantPositions : undefined) };
  if (kind === 'dead' || kind === 'finished') {
    for (const position of taken) marks[position] = kind;
    return { spentPlantPositions: marks };
  }
  for (const position of taken) delete marks[position];
  return {
    occupiedPlantPositions: points
      .filter((point) => point.areaId === area.id && !taken.includes(point.positionId))
      .map((point) => point.positionId),
    spentPlantPositions: Object.keys(marks).length ? marks : undefined,
  };
}

// The open drafts of the garden free the places a harvest freed in the rows they still have.
function draftsFollow(gardenId: string, bedId: string, freed: readonly PlantPosition[]) {
  const open = (fixture().drafts ?? []).filter((draft) => draft.gardenId === gardenId && !draft.closedAt);
  for (const draft of open) {
    const bed = draft.document.beds.find((item) => item.id === bedId);
    const { points } = previewPlan(bed?.areaPlan, bed ?? { widthCm: 0, lengthCm: 0 });
    const left = (areaId: string) =>
      points
        .filter((point) => point.areaId === areaId && !freed.some((place) => samePlace(place, point)))
        .map((point) => point.positionId);
    const rows = (bed?.areaPlan?.areas ?? []).filter(
      (area) => area.kind === 'rows' && freed.some((place) => place.areaId === area.id),
    );
    for (const area of rows) Object.assign(area, { occupiedPlantPositions: left(area.id) });
    if (rows.length) draft.version += 1;
  }
}

const samePlace = (one: PlantPosition, other: PlantPosition) =>
  one.areaId === other.areaId && one.positionId === other.positionId;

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
