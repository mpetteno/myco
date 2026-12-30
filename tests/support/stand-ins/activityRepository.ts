/*
 * The stand-in for activityRepository in the UI tests: planned and completed activities live in
 * the fixture's `activities`, and completing one adds its record to `records` and its seedbed
 * counts to `seedbedEvents`, as the database functions do, and answers the activity with that record. An activity changed since it was read,
 * or a draft version already recorded, is refused through the app's own activity error.
 */

import type { ActivityDetails, Activity } from '@/domain/activities/activities';
import { workAreaNumbers } from '@/domain/activities/activityProposals';
import type { ActivityChange, ActivityProposal } from '@/domain/activities/activityProposals';
import { numberedAmendments } from '@/domain/activities/amendments';
import { proposalComposter } from '@/domain/activities/composterWork';
import { reservesPositions } from '@/domain/activities/draftActivities';
import { bedAreas } from '@/domain/activities/preparationAmendments';
import { cropPositions, transplantArea } from '@/domain/activities/transplantPositions';
import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import type { AreaScope } from '@/domain/layout/areaPlan';
import type { Bed } from '@/domain/layout/bed';
import type { Composter } from '@/domain/layout/composter';
import { previewPlan } from '@/domain/layout/planPreview';
import { isSeedbedActivityType } from '@/domain/seedbed/recordedSeedbed';
import { activityTexts } from '@/features/records/api/activityErrors';
import type * as Real from '@/features/records/api/activityRepository';
import { errorCodes } from '@/shared/supabase/errorCodes';
import { sameData } from '@/shared/types/sameData';
import { localDay } from '@/shared/units/days';

import { wordedBy } from './failures';
import { answer, clone, fixture, logTo, passGate, refusal, replayed, standsInFor, wroteRow } from './fixture';
import type { FixtureRecord, FixtureActivity } from './fixture';
import { addSeedbedEvent } from './recordedSeedbedRepository';
import { addRecord, isDraftVersionRecorded, recordedLayout } from './recordingRepository';
import { catalogueCareRules } from './referenceRepository';
import { keepWorkPhotos } from './workPhotoRepository';

// A failure as the real repository throws it.
const activityFailure = wordedBy(activityTexts);

// The planned activity `current` names, or the refusal of a stale one.
function plannedActivity(current: Activity): FixtureActivity {
  const activity = fixture().activities?.find((value) => value.id === current.id);
  if (activity?.status !== 'planned' || activity.version !== current.version)
    throw activityFailure(refusal(errorCodes.rowChanged));
  return activity;
}

// Puts `saved` in place of the activity with its id.
function replaceActivity(saved: FixtureActivity): void {
  const data = fixture();
  data.activities = (data.activities ?? []).map((value) => (value.id === saved.id ? saved : value));
}

// The materials as the database places them in the bed of `garden`.
const placed = (
  amendments: Parameters<typeof numberedAmendments>[0],
  garden: Parameters<typeof bedAreas>[0],
  bedId: string,
) => clone(numberedAmendments(amendments, bedAreas(garden, bedId)) ?? []);

export const loadActivity: typeof Real.loadActivity = async (id) => {
  await passGate(fixture().activityLoad, activityFailure);
  const activity = fixture().activities?.find((value) => value.id === id);
  if (!activity) throw activityFailure(refusal(errorCodes.notAllowed));
  return clone(activity);
};

export const unplanDraftActivity: typeof Real.unplanDraftActivity = async (source, current) => {
  const data = fixture();
  const activity = data.activities?.find((value) => value.id === current.id);
  if (await isDraftVersionRecorded(source)) throw activityFailure(refusal(errorCodes.draftVersionRecorded));
  if (!activity) return;
  if (
    activity.sourceDraftId !== source.draftId ||
    activity.status !== 'planned' ||
    activity.version !== current.version
  )
    throw activityFailure(refusal(errorCodes.rowChanged));
  await passGate(data.unplanSave, activityFailure);
  data.activities = (data.activities ?? []).filter((value) => value.id !== current.id);
  await passGate(data.unplanResponse, activityFailure);
};

export const reviseActivity: typeof Real.reviseActivity = (current, details, request) =>
  reviseOrCancel(current, details, { request, cancel: false });

export const cancelActivity: typeof Real.cancelActivity = (current, details, request) =>
  reviseOrCancel(current, details, { request, cancel: true });

async function reviseOrCancel(
  current: Activity,
  details: ActivityDetails,
  { request, cancel }: { request: string; cancel: boolean },
): Promise<Activity> {
  plannedActivity(current);
  logTo('reviseWrites', clone({ current, details, request, cancel }));
  const saved = {
    ...clone(current),
    ...clone(details),
    version: current.version + 1,
    status: cancel ? 'cancelled' : 'planned',
  } as FixtureActivity;
  replaceActivity(saved);
  return clone(saved);
}

export const reviseTransplantBatch: typeof Real.reviseTransplantBatch = async (current, batch, date, request) => {
  const activity = plannedActivity(current);
  await passGate(fixture().reviseSave, activityFailure);
  const saved: FixtureActivity = {
    ...activity,
    transplantBatch: clone(batch),
    plannedDate: date,
    version: activity.version + 1,
    activityChanges: activity.activityChanges?.map((change) => ({ ...change, transplantBatch: clone(batch) })),
  };
  logTo('reviseWrites', { current, batch, date, request });
  replaceActivity(saved);
  return clone(saved);
};

export const completeActivity: typeof Real.completeActivity = async (
  current,
  { photoPaths, ...details },
  request,
  result,
) => {
  const { actual, amendments } = result ?? {};
  const data = fixture();
  await passGate(data.completionSave, activityFailure);
  // The database replays a request it knows: the activity as that request left it.
  const replayed = (data.completionWrites ?? []).some((write) => write.request === request);
  logTo(
    'completionWrites',
    clone({
      current,
      details,
      request,
      actual,
      ...(amendments && { amendments }),
      ...(photoPaths?.length && { photoPaths }),
    }),
  );
  const done = data.activities?.find((activity) => activity.id === current.id);
  if (replayed && done)
    return {
      activity: clone(done),
      record: clone(data.records?.find((item) => item.id === done.completionRecordId) ?? null),
    };
  const seedbed = isSeedbedActivityType(current.activityType);
  const sowing = current.activityType === 'seedbed_sowing';
  const record = {
    id: request,
    gardenId: current.gardenId,
    kind: current.bedId ? 'bed' : 'layout',
    bedId: current.bedId || undefined,
    order: (data.records?.length ?? 0) + 1,
    sourceVersion: 1,
    version: 1,
    recordedAt: '2026-11-24',
    actorId: null,
    ...details,
    title: current.title,
    areaNumbers: current.areaNumbers,
    scene: clone(current.plannedSnapshot),
  } as FixtureRecord;
  const completedPositions = actual?.[0]?.positions ?? current.transplantBatch?.positions;
  if (completedPositions) {
    const previous = recordedLayout(current.gardenId, details.date)?.scene;
    const currentArea = previous?.beds
      .find((bed) => bed.id === current.bedId)
      ?.areaPlan?.areas.find((area) => area.id === current.areaId) as { occupiedPlantPositions?: string[] } | undefined;
    const area = record.scene.beds
      .find((bed) => bed.id === current.bedId)
      ?.areaPlan?.areas.find((value) => value.id === current.areaId) as { occupiedPlantPositions?: string[] };
    area.occupiedPlantPositions = [...(currentArea?.occupiedPlantPositions ?? []), ...completedPositions].sort();
  }
  if (current.activityChanges?.some(({ facet }) => facet === 'plant-removal')) settleRemovals(record.scene);
  const changesLayout = !sowing && (!current.draftActivity || current.recordsLayout);
  if (changesLayout) addRecord(record);
  const first = actual?.[0];
  const usesStock =
    first?.seedbedCount === undefined
      ? current.transplantBatch?.source !== 'external'
      : first.seedbedCount > 0 || first.lost > 0 || first.discarded > 0;
  if (seedbed && usesStock)
    addSeedbedEvent({
      id: request,
      activityId: current.id,
      layoutRecordId: sowing ? undefined : record.id,
      date: details.date,
      notes: details.notes,
      kind: current.activityType,
      changes: (current.seedbedLines ?? []).map((line, index) => ({
        crop: line.crop,
        area: sowing ? undefined : line.sources[0],
        sown: sowing ? actual![index].actual : 0,
        transplanted: sowing ? 0 : (actual![index].seedbedCount ?? actual![index].actual),
        lost: actual![index].lost,
        discarded: actual![index].discarded,
      })),
    });
  const saved = {
    ...current,
    status: 'completed',
    completedAmendments: amendments
      ? placed(amendments, current.plannedSnapshot, current.bedId)
      : (current.amendments ?? []),
    completionRecordId: changesLayout ? record.id : undefined,
    completedDate: details.date,
    version: current.version + 1,
    ...(completedPositions
      ? { completedTransplantPositions: completedPositions, completedTransplantSeedbedCount: first?.seedbedCount }
      : {}),
  } as FixtureActivity;
  replaceActivity(saved);
  keepWorkPhotos(saved.id, photoPaths);
  answer('recordCompletion', activityFailure);
  return { activity: clone(saved), record: changesLayout ? clone(record) : null };
};

// A record holds the plants that stand: those a draft takes out leave its areas.
function settleRemovals(scene: GardenDocument): void {
  for (const bed of scene.beds) {
    const standing = previewPlan(bed.areaPlan, bed).areas;
    for (const area of bed.areaPlan?.areas ?? []) {
      if (area.kind !== 'rows' || !area.removedPlantPositions) continue;
      const occupiedPlantPositions = standing.get(area.id)?.points.map((point) => point.positionId) ?? [];
      Object.assign(area, { occupiedPlantPositions, removedPlantPositions: undefined });
    }
  }
}

// One proposal for each composter added, changed, moved or removed.
function composterProposals(before: readonly Composter[], after: readonly Composter[]): ActivityProposal[] {
  return [...new Set([...before, ...after].map(({ id }) => id))].flatMap((composter) => {
    const [old, next] = [before, after].map((list) => list.find(({ id }) => id === composter) ?? null);
    return sameData(old, next)
      ? []
      : [
          {
            type: 'composter' as const,
            changes: [{ facet: 'composter' as const, bed: null, area: null, composter, before: old, after: next }],
          },
        ];
  });
}

export const reviewDraftActivities: typeof Real.reviewDraftActivities = async (source) => {
  const data = fixture();
  data.reviewReads = (data.reviewReads ?? 0) + 1;
  await passGate(data.reviewRead, activityFailure);
  const activities = data.activities ?? [];
  const today = localDay();
  const latest = (data.records ?? [])
    .filter((record) => record.date <= today)
    .sort((a, b) => a.date.localeCompare(b.date) || a.order - b.order)
    .at(-1);
  const base = latest?.scene ?? { beds: [], dimensions: source.garden.dimensions, name: source.garden.name };
  const configured = data.activityProposals;
  const proposals = ((typeof configured === 'function' ? configured(source) : configured) as
    | readonly ActivityProposal[]
    | undefined) ?? [
    ...source.garden.beds.flatMap((bed): ActivityProposal[] => {
      const old = base.beds.find((value) => value.id === bed.id);
      return old?.xCm === bed.xCm && old?.yCm === bed.yCm
        ? []
        : [
            {
              type: 'layout',
              bedId: bed.id,
              changes: [{ facet: 'bed', bed: bed.id, area: null, before: undefined, after: bed }],
            },
          ];
    }),
    ...composterProposals(base.composters ?? [], source.garden.composters ?? []),
  ];
  const related = activities
    .filter(
      (activity) =>
        activity.sourceDraftId === source.draftId &&
        (activity.status !== 'cancelled' ||
          activity.plannedSourceVersion === source.version ||
          activity.greenManureSowing ||
          activity.greenManureCut),
    )
    .map((activity) => ({
      id: activity.id,
      title: activity.title,
      areaNumbers: activity.areaNumbers,
      date: activity.plannedDate,
      type: activity.activityType,
      bedId: activity.bedId,
      bedName: activity.bedName,
      areaId: activity.areaId,
      status: activity.status,
      changes: activity.activityChanges,
      seedbedLines: activity.seedbedLines,
      greenManureCut: activity.greenManureCut,
      sourceVersion: activity.plannedSourceVersion!,
      completedDate: activity.completedDate,
      transplantBatch: activity.transplantBatch,
      sowingBatchId: activity.sowingBatchId,
      completedTransplantPositions: activity.completedTransplantPositions,
      completedTransplantSeedbedCount: activity.completedTransplantSeedbedCount,
      ...(activity.amendments?.length && { amendments: activity.amendments }),
      ...(activity.completedAmendments?.length && { completedAmendments: activity.completedAmendments }),
    }));
  return clone({
    base,
    baseId: latest?.id ?? null,
    baseVersion: latest?.version ?? 1,
    proposals,
    related,
    recorded: await isDraftVersionRecorded(source),
    transplantReservations: activities
      .filter((activity) => activity.status === 'planned' && reservesPositions(activity))
      .map((activity) => ({
        id: activity.id,
        bedId: activity.bedId,
        areaId: activity.areaId,
        changes: activity.activityChanges,
      })),
  });
};

// The numbers of the areas a work names, as the database keeps them with it (`private.area_numbers`): of its
// one area, of a mulch several share and of plants taken out of several, each as the draft numbers it, and
// one the draft does not have as the garden does.
const keptNumbers = (
  { activityType: type, bedId, areaId, activityChanges: changes }: FixtureActivity,
  draft: GardenDocument,
  base: GardenDocument,
): string | undefined =>
  areaId || type === 'mulch' || type === 'planting'
    ? workAreaNumbers(draft, base, { type, bedId, areaId, changes })
    : undefined;

// The part of a mulch change that lays one layer, as `private.mulch_layer_change` cuts it.
const laidLayer =
  (number: number | undefined) =>
  (change: ActivityChange): ActivityChange => {
    const layers = change.after;
    if (!number || !Array.isArray(layers)) return change;
    const under = number > 1 ? layers.slice(0, number - 1) : change.before;
    return { ...change, before: under, after: layers.slice(0, number), layer: { number, of: layers.length } };
  };

// The change of a planting that sows one crop of its area, as `private.crop_sowing_change` cuts it.
const soleSowing = (
  change: ActivityChange,
  { sownCropKey = '', ...scope }: AreaScope & { readonly sownCropKey?: string },
  document: GardenDocument,
): ActivityChange => {
  const layout = transplantArea(document, scope);
  return {
    ...change,
    facet: 'crop-sowing',
    cropKey: sownCropKey,
    positions: layout ? cropPositions(layout, sownCropKey) : [],
  };
};

export const scheduleDraftActivities: typeof Real.scheduleDraftActivities = async (
  { source, review },
  rows,
  request,
) => {
  const data = fixture();
  logTo('scheduleRequests', request);
  await passGate(data.planSave, activityFailure);
  const draft = data.drafts?.find((value) => value.id === source.draftId);
  if (!draft) throw activityFailure(refusal(errorCodes.notAllowed));
  const { name, dimensions, beds, composters } = draft.document;
  const manureSowings = new Map<string, string>();
  const scheduled = rows.map((row) => {
    const id = crypto.randomUUID();
    const bed = beds.find((value) => value.id === row.bedId);
    logTo('planWrites', clone({ source, details: row, id, request }));
    const scope = JSON.stringify([row.bedId, row.areaId]);
    if (row.greenManureSowing) manureSowings.set(scope, id);
    const greenManureCut = row.greenManureCut && {
      ...row.greenManureCut,
      sowingId: row.greenManureCut.sowingId ?? manureSowings.get(scope),
    };
    const scheduled = {
      ...clone(row),
      ...(greenManureCut ? { greenManureCut } : {}),
      amendments: placed(row.amendments, draft.document, row.bedId),
      id,
      gardenId: source.garden.id,
      version: 1,
      order: 1,
      status: 'planned',
      draftActivity: true,
      recordsLayout: ['layout', 'composter', 'planting', 'mulch', 'transplant'].includes(row.activityType),
      bedName: bed?.name,
      areaNumber: row.areaId ? bed!.areaPlan!.areas.findIndex((area) => area.id === row.areaId) + 1 : undefined,
      plannedSnapshot: clone({ name, dimensions, beds, composters }),
      sourceDraftId: source.draftId,
      plannedSourceVersion: source.version,
      activityChanges: review.proposals
        .filter(
          (candidate) =>
            (candidate.type === row.activityType ||
              (candidate.type === 'planting' && row.activityType === 'transplant')) &&
            (candidate.bedId ?? '') === (row.bedId ?? '') &&
            (candidate.areaId === row.areaId || !!row.areaIds?.includes(candidate.areaId ?? '')) &&
            proposalComposter(candidate) === row.composterId,
        )
        // Taking plants out of an area is work of its own, apart from what is planted there; of
        // several areas it also takes those of the areas the draft empties.
        .map(({ changes = [] }) =>
          changes.filter(
            ({ facet, after }) =>
              (facet === 'plant-removal' || (!!row.areaIds && facet === 'crop' && after === null)) ===
              !!row.plantRemoval,
          ),
        )
        .flatMap((changes) =>
          changes.map(laidLayer(row.mulchLayer)).map((change): ActivityChange => {
            if (row.sownCropKey) return soleSowing(change, row, draft.document);
            return row.transplantBatch && change.facet === 'crop'
              ? {
                  ...change,
                  facet: 'transplant-positions',
                  cropKey: row.transplantBatch.cropKey,
                  transplantBatch: row.transplantBatch,
                }
              : change;
          }),
        ),
    } as unknown as FixtureActivity;
    return { ...scheduled, areaNumbers: keptNumbers(scheduled, draft.document, review.base) };
  });
  (data.activities ??= []).push(...scheduled);
  return clone(scheduled);
};

export const recordDraftActivity: typeof Real.recordDraftActivity = async (
  reviewed,
  { row, details, actual },
  request,
) => {
  const data = fixture();
  // The database replays a recording it has a receipt for: the activity it completed, and its record.
  const receipt = data.activities?.find((activity) => activity.id === data.recordReceipts?.[request]);
  if (receipt) return completeActivity(receipt, details, request, { actual });
  const activities = [...(data.activities ?? [])];
  const planWrites = [...(data.planWrites ?? [])];
  let scheduled: string | undefined;
  try {
    const [activity] = await scheduleDraftActivities(reviewed, [{ ...row, plannedDate: details.date }], request);
    scheduled = activity.id;
    const completion = await completeActivity(activity, details, request, { actual });
    (data.recordReceipts ??= {})[request] = activity.id;
    return completion;
  } catch (problem) {
    // An answer lost after the work was done leaves it done, with its receipt; any other failure keeps nothing.
    const done = data.activities?.find((activity) => activity.id === scheduled);
    if (done?.status === 'completed') (data.recordReceipts ??= {})[request] = done.id;
    else {
      data.activities = activities;
      data.planWrites = planWrites;
    }
    throw problem;
  }
};

export const recordDraftActivities: typeof Real.recordDraftActivities = async (reviewed, { work, date }, request) => {
  const data = fixture();
  const activities = [...(data.activities ?? [])];
  const planWrites = [...(data.planWrites ?? [])];
  const records = [...(data.records ?? [])];
  try {
    const done: Activity[] = [];
    for (const item of work) {
      const [planned] =
        'activityId' in item
          ? activities.filter(({ id }) => id === item.activityId)
          : await scheduleDraftActivities(reviewed, [{ ...item, plannedDate: date }], request);
      done.push(
        (await completeActivity(planned, { date, title: planned.title, notes: '' }, crypto.randomUUID())).activity,
      );
    }
    return done;
  } catch (problem) {
    // All of them or none.
    Object.assign(data, { activities, planWrites, records });
    throw problem;
  }
};

// The refusal of a database function, as the real repository throws it.
const refuse = (code: string) => activityFailure(refusal(code));

// Whether the care rule of `link` is one the catalogue holds as first written, on areas `bed` has.
function knownCare(link: NonNullable<Real.AddedWork['details']['care']>, bed: Bed | undefined): boolean {
  const areas = new Set(bed?.areaPlan?.areas.map((area) => area.id));
  return catalogueCareRules().some((rule) => rule.id === link.ruleId) && link.areaIds.every((id) => areas.has(id));
}

/**
 * Work added without a draft, as add_garden_activity takes it. The request's id becomes the
 * activity's, so a request sent again answers the activity it added and adds nothing; with other
 * content it is refused (22023), and so is one whose id an activity changed since holds (40001) or
 * another garden's has (42501). Work done on a day to come (P4522), on a bed the recorded garden
 * does not have, for a care the catalogue does not hold or on areas the bed does not have, or with
 * materials on work that is no care (22023) is refused before anything is written.
 */
export const addActivity: typeof Real.addActivity = async ({ details, done, photoPaths }, request) => {
  const data = fixture();
  logTo('addWrites', clone({ details, done, photoPaths, request }));
  await passGate(data.addSave, activityFailure);
  const content = { details, done, photoPaths: photoPaths ?? [] };
  const title = details.title.trim();
  const unlinked = details.care && (details.activityType !== 'care' || !details.bedId);
  if (!title || title.length > 120 || (!done && photoPaths?.length) || unlinked) throw refuse(errorCodes.invalidInput);
  const existing = data.activities?.find((value) => value.id === request);
  if (existing) {
    if (existing.gardenId !== details.gardenId) throw refuse(errorCodes.notAllowed);
    if (replayed(request, request, content, activityFailure)) return clone(existing);
    throw refuse(errorCodes.rowChanged);
  }
  if (done && details.plannedDate > localDay()) throw refuse(errorCodes.recordDateInFuture);
  const scene = recordedLayout(details.gardenId, localDay())?.scene;
  const bed = scene?.beds.find((value) => value.id === details.bedId);
  if (details.bedId && !bed) throw refuse(errorCodes.invalidInput);
  if (details.care && !knownCare(details.care, bed)) throw refuse(errorCodes.invalidInput);
  const spread = placed(details.amendments, scene, details.bedId);
  if (spread.length && details.activityType !== 'care') throw refuse(errorCodes.invalidInput);
  const activity = {
    ...clone(details),
    title,
    amendments: spread,
    ...(done && { completedAmendments: spread }),
    id: request,
    order: (data.activities ?? []).length + 1,
    version: 1,
    bedName: bed?.name,
    status: done ? 'completed' : 'planned',
    completedDate: done ? details.plannedDate : undefined,
    completedNotes: done ? details.notes : undefined,
    draftActivity: true,
    recordsLayout: false,
    activityChanges: [],
  } as FixtureActivity;
  (data.activities ??= []).push(activity);
  keepWorkPhotos(request, photoPaths);
  wroteRow(request, request, content);
  answer('addActivity', activityFailure);
  return clone(activity);
};

/**
 * The materials of an activity, as save_garden_amendments takes them: an activity that is gone is
 * refused (P0002), a request sent again answers the activity as it left it, and one read before
 * the activity changed, or cancelled since, is a conflict (40001). Only layout work and care on
 * a bed take materials (22023).
 */
export const saveAmendments: typeof Real.saveAmendments = async (current, amendments, request) => {
  const activity = fixture().activities?.find((value) => value.id === current.id);
  if (!activity) throw refuse(errorCodes.notFound);
  if (replayed(activity.id, request, amendments, activityFailure)) return clone(activity);
  if (activity.version !== current.version || activity.status === 'cancelled') throw refuse(errorCodes.rowChanged);
  if (!['layout', 'care'].includes(activity.activityType) || !activity.bedId) throw refuse(errorCodes.invalidInput);
  logTo('amendmentWrites', clone({ activity: current.id, amendments, request }));
  const scene = activity.plannedSnapshot ?? recordedLayout(activity.gardenId, localDay())?.scene;
  const lines = placed(amendments, scene, activity.bedId);
  const saved: FixtureActivity = {
    ...activity,
    ...(activity.status === 'completed' ? { completedAmendments: lines } : { amendments: lines }),
    version: activity.version + 1,
  };
  replaceActivity(saved);
  wroteRow(activity.id, request, amendments);
  answer('saveAmendments', activityFailure);
  return clone(saved);
};

standsInFor<typeof Real>({
  saveAmendments,
  addActivity,
  loadActivity,
  unplanDraftActivity,
  reviseActivity,
  cancelActivity,
  reviseTransplantBatch,
  completeActivity,
  reviewDraftActivities,
  scheduleDraftActivities,
  recordDraftActivity,
  recordDraftActivities,
});
