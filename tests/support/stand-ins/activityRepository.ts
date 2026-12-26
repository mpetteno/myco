/*
 * The stand-in for activityRepository in the UI tests: planned and completed activities live in
 * the fixture's `activities`, and completing one adds its record to `records` and its seedbed
 * counts to `seedbedEvents`, as the database functions do, and answers the activity with that record. An activity changed since it was read,
 * or a draft version already recorded, is refused through the app's own activity error.
 */

import type { ActivityDetails, Activity } from '@/domain/activities/activities';
import type { ActivityChange, ActivityProposal } from '@/domain/activities/activityProposals';
import { proposalComposter } from '@/domain/activities/composterWork';
import type { Composter } from '@/domain/layout/composter';
import { isSeedbedActivityType } from '@/domain/seedbed/recordedSeedbed';
import { activityTexts } from '@/features/records/api/activityErrors';
import type * as Real from '@/features/records/api/activityRepository';
import { errorCodes } from '@/shared/supabase/errorCodes';
import { sameData } from '@/shared/types/sameData';
import { localDay } from '@/shared/units/days';

import { wordedBy } from './failures';
import { answer, clone, fixture, logTo, passGate, refusal, standsInFor } from './fixture';
import type { FixtureRecord, FixtureActivity } from './fixture';
import { addSeedbedEvent } from './recordedSeedbedRepository';
import { addRecord, isDraftVersionRecorded, recordedLayout } from './recordingRepository';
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
  const actual = result?.actual;
  const data = fixture();
  await passGate(data.completionSave, activityFailure);
  // The database replays a request it knows: the activity as that request left it.
  const replayed = (data.completionWrites ?? []).some((write) => write.request === request);
  logTo('completionWrites', clone({ current, details, request, actual, ...(photoPaths?.length && { photoPaths }) }));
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
    status: 'completed',
    order: (data.records?.length ?? 0) + 1,
    sourceVersion: 1,
    version: 1,
    recordedAt: '2026-11-24',
    actorId: null,
    ...details,
    title: current.title,
    scene: clone(current.plannedSnapshot),
  } as FixtureRecord;
  const completedPositions = current.transplantBatch ? actual?.[0]?.positions : undefined;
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
        (activity.status === 'planned' ||
          activity.plannedSourceVersion === source.version ||
          activity.greenManureSowing ||
          activity.greenManureCut),
    )
    .map((activity) => ({
      id: activity.id,
      title: activity.title,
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
    }));
  return clone({
    base,
    baseId: latest?.id ?? null,
    baseVersion: latest?.version ?? 1,
    proposals,
    related,
    recorded: await isDraftVersionRecorded(source),
    transplantReservations: activities
      .filter((activity) => activity.activityType === 'transplant' && activity.status === 'planned')
      .map((activity) => ({
        id: activity.id,
        bedId: activity.bedId,
        areaId: activity.areaId,
        changes: activity.activityChanges,
      })),
  });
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
    return {
      ...clone(row),
      ...(greenManureCut ? { greenManureCut } : {}),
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
            candidate.areaId === row.areaId &&
            proposalComposter(candidate) === row.composterId,
        )
        .flatMap((candidate) =>
          (candidate.changes ?? []).map((change): ActivityChange =>
            row.transplantBatch && change.facet === 'crop'
              ? {
                  ...change,
                  facet: 'transplant-positions',
                  cropKey: row.transplantBatch.cropKey,
                  transplantBatch: row.transplantBatch,
                }
              : change,
          ),
        ),
    } as unknown as FixtureActivity;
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

standsInFor<typeof Real>({
  loadActivity,
  unplanDraftActivity,
  reviseActivity,
  cancelActivity,
  reviseTransplantBatch,
  completeActivity,
  reviewDraftActivities,
  scheduleDraftActivities,
  recordDraftActivity,
});
