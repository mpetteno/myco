/*
 * The stand-in for completedActivityRepository in the UI tests: an activity undone is logged in
 * `undoWrites` after the `undoSave` gate, and one divided into turns in `splitWrites` after the
 * `splitSave` gate. Each answers and refuses as its function of the database does
 * (undo_garden_activity, split_garden_planting), through the app's own activity errors.
 */

import { transplantArea } from '@/domain/activities/transplantPositions';
import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import { cropSelectionKey } from '@/domain/layout/cropSnapshot';
import { activityTexts } from '@/features/records/api/activityErrors';
import type * as Real from '@/features/records/api/completedActivityRepository';
import { errorCodes } from '@/shared/supabase/errorCodes';

import { wordedBy } from './failures';
import { answer, fixture, logTo, passGate, refusal, replayed, standsInFor, wroteRow } from './fixture';
import type { FixtureActivity, StandInFixture } from './fixture';

type SeedbedOfGarden = NonNullable<StandInFixture['seedbedEvents']>[number];

// A failure as the real repository throws it.
const activityFailure = wordedBy(activityTexts);

/**
 * Takes the activity back as undo_garden_activity does. An activity that is gone, and a request sent again, are
 * answered without writing anything; one that changed or is no longer done is refused as changed (40001). Later
 * work that depends on it refuses it (P4527), named with the numbers of its areas and its day: the cut of a green
 * manure that is done, for its sowing, and the first work that took seedlings the activity sowed, once the seedbed
 * would hold fewer than none without them. Its record goes, with its events of the seedbed and its photos. The
 * activity goes with them when it is a loss or a discard of the seedbed, or work of a draft that changed the
 * layout (a green manure sowing while its cut is still planned stays); other work is planned again, without what
 * completing it wrote. What later records hold, and whether they can do without the work (P4527 again), is the
 * database's to find: a test that needs it sets `records` itself, or `failing('undo', …)`.
 */
export const undoActivity: typeof Real.undoActivity = async (current, request) => {
  const data = fixture();
  await passGate(data.undoSave, activityFailure);
  logTo('undoWrites', { id: current.id, version: current.version, request });
  const activity = data.activities?.find((value) => value.id === current.id);
  if (!activity) return;
  const content = ['undo', current.version];
  if (replayed(activity.id, request, content, activityFailure)) return;
  if (activity.status !== 'completed' || activity.version !== current.version)
    throw activityFailure(refusal(errorCodes.rowChanged));
  const cuts = (data.activities ?? []).filter((cut) => cut.greenManureCut?.sowingId === activity.id);
  const cutDone = cuts.find((cut) => cut.status === 'completed');
  if (cutDone) throw activityFailure(laterWork(cutDone));
  const seedbed = (data.seedbedEvents ?? []).filter((event) => event.activityId !== activity.id);
  if (overdrawn(seedbed, activity.gardenId)) throw activityFailure(laterWork(firstUse(seedbed, activity)));

  const { completionRecordId } = activity;
  data.records = data.records?.filter((record) => record.id !== completionRecordId);
  if (data.seedbedEvents) data.seedbedEvents = seedbed;
  data.workPhotos = Object.fromEntries(Object.entries(data.workPhotos ?? {}).filter(([id]) => id !== current.id));
  const ofSeedbed = activity.activityType === 'seedbed_loss' || activity.activityType === 'seedbed_discard';
  const layoutWorkOfDraft =
    activity.sourceDraftId !== undefined &&
    (activity.activityChanges?.length ?? 0) > 0 &&
    activity.activityType !== 'seedbed_sowing' &&
    !activity.greenManureCut &&
    !cuts.some((cut) => cut.status === 'planned');
  if (ofSeedbed || layoutWorkOfDraft) {
    data.activities = data.activities?.filter((value) => value.id !== current.id);
    answer('undoActivity', activityFailure);
    return;
  }
  Object.assign(activity, {
    status: 'planned',
    version: activity.version + 1,
    completedDate: undefined,
    completedNotes: undefined,
    completionRecordId: undefined,
    completedAmendments: [],
    completedTransplantPositions: undefined,
    completedTransplantSeedbedCount: undefined,
  });
  wroteRow(activity.id, request, content);
  answer('undoActivity', activityFailure);
};

// The refusal of private.refuse_undo: later work depends on this one, named when the database finds which.
const laterWork = (work: FixtureActivity | undefined): { message: string; code: string; details: string } => ({
  ...refusal(errorCodes.laterWorkDepends),
  details: JSON.stringify(work ? { title: work.title, areaNumbers: work.areaNumbers, date: work.completedDate } : {}),
});

// Whether what is left of a crop in the seedbed of the garden goes below nothing on some day, as
// private.check_seedbed_balance asks of the events in the order they happened.
function overdrawn(events: readonly SeedbedOfGarden[], gardenId: string): boolean {
  const left = new Map<string, number>();
  const inOrder = events
    .filter((event) => !event.gardenId || event.gardenId === gardenId)
    .sort((a, b) => a.date.localeCompare(b.date) || a.order - b.order);
  for (const event of inOrder) {
    for (const { crop, sown, transplanted, lost, discarded } of event.changes) {
      const key = cropSelectionKey(crop);
      left.set(key, (left.get(key) ?? 0) + sown - transplanted - lost - discarded);
    }
    if ([...left.values()].some((count) => count < 0)) return true;
  }
  return false;
}

// The first work, from the day `sowing` was done, that took seedlings of a crop it sowed.
function firstUse(events: readonly SeedbedOfGarden[], sowing: FixtureActivity): FixtureActivity | undefined {
  const sown = new Set(sowing.seedbedLines?.map((line) => cropSelectionKey(line.crop)));
  const [use] = events
    .filter(
      (event) =>
        event.kind !== 'seedbed_sowing' &&
        event.date >= (sowing.completedDate ?? '') &&
        event.changes.some((change) => sown.has(cropSelectionKey(change.crop))),
    )
    .sort((a, b) => a.date.localeCompare(b.date) || a.order - b.order);
  return fixture().activities?.find((activity) => activity.id === use?.activityId);
}

// Every position of the area of `activity` in `scene`, and those that hold a plant there.
function areaPlants(scene: GardenDocument, activity: FixtureActivity) {
  const layout = transplantArea(scene, { bedId: activity.bedId, areaId: activity.areaId });
  const all = layout?.points.map((point) => point.positionId) ?? [];
  return { layout, all, standing: layout?.area.occupiedPlantPositions ?? all };
}

// The plants `activity` put in, as private.planted_in_part reads them: those it says, or every position of its
// area. Work that is no planting of one crop in rows, or that used seedlings of the seedbed, is refused.
function plantedBy(activity: FixtureActivity, scene: GardenDocument): readonly string[] {
  const { layout, all } = areaPlants(scene, activity);
  const crops = new Set(layout?.points.map((point) => cropSelectionKey(point.crop)));
  if (
    !['planting', 'transplant'].includes(activity.activityType) ||
    crops.size !== 1 ||
    (activity.completedTransplantSeedbedCount ?? 0) > 0
  )
    throw activityFailure(refusal(errorCodes.invalidInput));
  return activity.completedTransplantPositions ?? all;
}

/**
 * The activity keeps the plants, the title and the work of its first turn, as split_garden_planting leaves it: its
 * record and every later one lose the other plants it put in and move a version on, the earlier ones stay as they
 * are, and its record takes the title of the turn. A request sent again answers without writing anything; a
 * planting that is gone (P0002), that changed or lost its record (40001), that is no planting of one crop in
 * rows (22023), or that is asked for plants it did not put in (P4525) is refused as the function refuses it.
 * Later work that depends on the plants (P4527) is the database's to find: a test sets `failing('split', …)`.
 */
export const splitPlanting: typeof Real.splitPlanting = async (current, turn, request) => {
  const data = fixture();
  await passGate(data.splitSave, activityFailure);
  logTo('splitWrites', { id: current.id, version: current.version, ...turn, request });
  const activity = data.activities?.find((value) => value.id === current.id);
  if (!activity) throw activityFailure(refusal(errorCodes.notFound));
  const content = { version: current.version, ...turn };
  if (replayed(activity.id, request, content, activityFailure)) return;
  const recorded = data.records?.find((record) => record.id === activity.completionRecordId && !record.deleted);
  if (!recorded || activity.status !== 'completed' || activity.version !== current.version)
    throw activityFailure(refusal(errorCodes.rowChanged));
  const planted = plantedBy(activity, recorded.scene);
  const kept = new Set(turn.positions);
  if (!kept.size || kept.size !== turn.positions.length || !turn.positions.every((id) => planted.includes(id)))
    throw activityFailure(refusal(errorCodes.transplantPositionsInvalid));
  const gone = new Set(planted.filter((position) => !kept.has(position)));
  const from = [recorded.date, recorded.order] as const;
  for (const later of data.records ?? []) {
    const before = later.date < from[0] || (later.date === from[0] && later.order < from[1]);
    if (later.deleted || later.gardenId !== recorded.gardenId || before) continue;
    const { layout, standing } = areaPlants(later.scene, activity);
    if (layout)
      Object.assign(layout.area, { occupiedPlantPositions: standing.filter((position) => !gone.has(position)) });
    Object.assign(later, { version: later.version + 1, ...(later === recorded && { title: turn.title.trim() }) });
  }
  const [change] = activity.activityChanges ?? [];
  const cropKey = change?.cropKey ?? cropKeyOf(recorded.scene, activity);
  const transplantBatch = { cropKey, source: 'external' as const, seedbedCount: 0, positions: turn.positions };
  Object.assign(activity, {
    activityType: 'transplant',
    transplantBatch,
    activityChanges: change && [{ ...change, facet: 'transplant-positions', cropKey, transplantBatch }],
    title: turn.title.trim(),
    workItems: turn.workItems,
    completedTransplantPositions: turn.positions,
    completedTransplantSeedbedCount: 0,
    version: activity.version + 1,
  });
  wroteRow(activity.id, request, content);
  answer('splitPlanting', activityFailure);
};

// The crop of the area of `activity` in `scene`, as a planting of one crop names it.
const cropKeyOf = (scene: GardenDocument, activity: FixtureActivity): string => {
  const [point] = areaPlants(scene, activity).layout?.points ?? [];
  return point ? cropSelectionKey(point.crop) : '';
};

standsInFor<typeof Real>({ splitPlanting, undoActivity });
