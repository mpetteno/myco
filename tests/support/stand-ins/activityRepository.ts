/*
 * The stand-in for activityRepository in the UI tests: planned and completed activities live in
 * the fixture's `tasks`, and completing one adds its record to `historyEvents` and its seedbed
 * counts to `seedbedEvents`, as the database functions do, and answers the task with that record. An activity changed since it was read,
 * or a draft version already recorded, is refused through the app's own timeline error.
 */

import type { ActivityChange, Suggestion } from '@/domain/activities/draftActivityPlan';
import type { PlannedTask } from '@/domain/activities/gardenTimeline';
import type { TaskDetails } from '@/domain/activities/workModel';
import { isSeedbedActivityType } from '@/domain/seedbed/recordedSeedbed';
import type * as Real from '@/features/records/api/activityRepository';
import { timelineTexts } from '@/features/records/api/timelineErrors';
import { errorCodes } from '@/shared/supabase/errorCodes';
import { localDay } from '@/shared/units/days';

import { wordedBy } from './failures';
import { answer, clone, fixture, logTo, passGate, refusal, standsInFor } from './fixture';
import type { FixtureEvent, FixtureTask } from './fixture';
import { addSeedbedEvent } from './recordedSeedbedRepository';
import { addRecord, isDraftVersionRecorded, recordedLayout } from './recordingRepository';

// A failure as the real repository throws it.
const timelineFailure = wordedBy(timelineTexts);

// The planned activity `current` names, or the refusal of a stale one.
function plannedTask(current: PlannedTask): FixtureTask {
  const task = fixture().tasks?.find((value) => value.id === current.id);
  if (task?.status !== 'planned' || task.version !== current.version)
    throw timelineFailure(refusal(errorCodes.rowChanged));
  return task;
}

// Puts `saved` in place of the activity with its id.
function replaceTask(saved: FixtureTask): void {
  const data = fixture();
  data.tasks = (data.tasks ?? []).map((value) => (value.id === saved.id ? saved : value));
}

export const loadActivity: typeof Real.loadActivity = async (id) => {
  const task = fixture().tasks?.find((value) => value.id === id);
  if (!task) throw timelineFailure(refusal(errorCodes.notAllowed));
  return clone(task);
};

export const unplanDraftActivity: typeof Real.unplanDraftActivity = async (source, current) => {
  const data = fixture();
  const task = data.tasks?.find((value) => value.id === current.id);
  if (await isDraftVersionRecorded(source)) throw timelineFailure(refusal(errorCodes.draftVersionRecorded));
  if (!task) return;
  if (task.sourceDraftId !== source.draftId || task.status !== 'planned' || task.version !== current.version)
    throw timelineFailure(refusal(errorCodes.rowChanged));
  await passGate(data.unplanSave, timelineFailure);
  data.tasks = (data.tasks ?? []).filter((value) => value.id !== current.id);
  await passGate(data.unplanResponse, timelineFailure);
};

export const reviseActivity: typeof Real.reviseActivity = (current, details, request) =>
  reviseOrCancel(current, details, { request, cancel: false });

export const cancelActivity: typeof Real.cancelActivity = (current, details, request) =>
  reviseOrCancel(current, details, { request, cancel: true });

async function reviseOrCancel(
  current: PlannedTask,
  details: TaskDetails,
  { request, cancel }: { request: string; cancel: boolean },
): Promise<PlannedTask> {
  plannedTask(current);
  logTo('reviseWrites', clone({ current, details, request, cancel }));
  const saved = {
    ...clone(current),
    ...clone(details),
    version: current.version + 1,
    status: cancel ? 'cancelled' : 'planned',
  } as FixtureTask;
  replaceTask(saved);
  return clone(saved);
}

export const reviseTransplantBatch: typeof Real.reviseTransplantBatch = async (current, batch, date, request) => {
  const task = plannedTask(current);
  await passGate(fixture().reviseSave, timelineFailure);
  const saved: FixtureTask = {
    ...task,
    transplantBatch: clone(batch),
    plannedDate: date,
    version: task.version + 1,
    activityChanges: task.activityChanges?.map((change) => ({ ...change, transplantBatch: clone(batch) })),
  };
  logTo('reviseWrites', { current, batch, date, request });
  replaceTask(saved);
  return clone(saved);
};

export const completeActivity: typeof Real.completeActivity = async (current, details, request, result) => {
  const actual = result?.actual;
  const data = fixture();
  await passGate(data.completionSave, timelineFailure);
  // The database replays a request it knows: the task as that request left it.
  const replayed = (data.completionWrites ?? []).some((write) => write.request === request);
  logTo('completionWrites', clone({ current, details, request, actual }));
  const done = data.tasks?.find((task) => task.id === current.id);
  if (replayed && done)
    return {
      task: clone(done),
      record: clone(data.historyEvents?.find((item) => item.id === done.completionEventId) ?? null),
    };
  const seedbed = isSeedbedActivityType(current.activityType);
  const sowing = current.activityType === 'seedbed_sowing';
  const event = {
    id: request,
    gardenId: current.gardenId,
    kind: current.bedId ? 'bed' : 'layout',
    bedId: current.bedId || undefined,
    status: 'completed',
    order: (data.historyEvents?.length ?? 0) + 1,
    sourceVersion: 1,
    eventVersion: 1,
    recordedAt: '2026-11-24',
    actorId: null,
    ...details,
    title: current.title,
    document: clone(current.plannedSnapshot),
  } as FixtureEvent;
  const completedPositions = current.transplantBatch ? actual?.[0]?.positions : undefined;
  if (completedPositions) {
    const previous = recordedLayout(current.gardenId, details.date)?.document;
    const currentArea = previous?.beds
      .find((bed) => bed.id === current.bedId)
      ?.areaPlan?.areas.find((area) => area.id === current.areaId) as { occupiedPlantPositions?: string[] } | undefined;
    const area = event.document.beds
      .find((bed) => bed.id === current.bedId)
      ?.areaPlan?.areas.find((value) => value.id === current.areaId) as { occupiedPlantPositions?: string[] };
    area.occupiedPlantPositions = [...(currentArea?.occupiedPlantPositions ?? []), ...completedPositions].sort();
  }
  const changesLayout = !sowing && (!current.draftActivity || current.recordsLayout);
  if (changesLayout) addRecord(event);
  const first = actual?.[0];
  const usesStock =
    first?.seedbedCount === undefined
      ? current.transplantBatch?.source !== 'external'
      : first.seedbedCount > 0 || first.lost > 0 || first.discarded > 0;
  if (seedbed && usesStock)
    addSeedbedEvent({
      id: request,
      taskId: current.id,
      layoutEventId: sowing ? undefined : event.id,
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
    completionEventId: changesLayout ? event.id : undefined,
    completedDate: details.date,
    version: current.version + 1,
    ...(completedPositions
      ? { completedTransplantPositions: completedPositions, completedTransplantSeedbedCount: first?.seedbedCount }
      : {}),
  } as FixtureTask;
  replaceTask(saved);
  answer('recordCompletion', timelineFailure);
  return { task: clone(saved), record: changesLayout ? clone(event) : null };
};

export const reviewDraftActivities: typeof Real.reviewDraftActivities = async (source) => {
  const data = fixture();
  data.reviewReads = (data.reviewReads ?? 0) + 1;
  await passGate(data.reviewRead, timelineFailure);
  const tasks = data.tasks ?? [];
  const today = localDay();
  const latest = (data.historyEvents ?? [])
    .filter((event) => event.date <= today)
    .sort((a, b) => a.date.localeCompare(b.date) || a.order - b.order)
    .at(-1);
  const base = latest?.document ?? { beds: [], dimensions: source.garden.dimensions, name: source.garden.name };
  const configured = data.activityProposals;
  const proposals =
    ((typeof configured === 'function' ? configured(source) : configured) as readonly Suggestion[] | undefined) ??
    source.garden.beds.flatMap((bed): Suggestion[] => {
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
    });
  const related = tasks
    .filter(
      (task) =>
        task.sourceDraftId === source.draftId &&
        (task.status === 'planned' ||
          task.plannedSourceVersion === source.version ||
          task.greenManureSowing ||
          task.greenManureCut),
    )
    .map((task) => ({
      id: task.id,
      title: task.title,
      date: task.plannedDate,
      type: task.activityType,
      bedId: task.bedId,
      areaId: task.areaId,
      status: task.status,
      changes: task.activityChanges,
      seedbedLines: task.seedbedLines,
      greenManureCut: task.greenManureCut,
      sourceVersion: task.plannedSourceVersion!,
      completedDate: task.completedDate,
      transplantBatch: task.transplantBatch,
      sowingBatchId: task.sowingBatchId,
      completedTransplantPositions: task.completedTransplantPositions,
      completedTransplantSeedbedCount: task.completedTransplantSeedbedCount,
    }));
  return clone({
    base,
    baseId: latest?.id ?? null,
    baseVersion: latest?.eventVersion ?? 1,
    proposals,
    related,
    recorded: await isDraftVersionRecorded(source),
    transplantReservations: tasks
      .filter((task) => task.activityType === 'transplant' && task.status === 'planned')
      .map((task) => ({ id: task.id, bedId: task.bedId, areaId: task.areaId, changes: task.activityChanges })),
  });
};

export const scheduleDraftActivities: typeof Real.scheduleDraftActivities = async (
  { source, review },
  rows,
  request,
) => {
  const data = fixture();
  logTo('scheduleRequests', request);
  await passGate(data.planSave, timelineFailure);
  const draft = data.drafts?.find((value) => value.id === source.draftId);
  if (!draft) throw timelineFailure(refusal(errorCodes.notAllowed));
  const { name, dimensions, beds } = draft.document;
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
      recordsLayout: ['layout', 'planting', 'mulch', 'transplant'].includes(row.activityType),
      bedName: bed?.name,
      areaNumber: row.areaId ? bed!.areaPlan!.areas.findIndex((area) => area.id === row.areaId) + 1 : undefined,
      plannedSnapshot: clone({ name, dimensions, beds }),
      sourceDraftId: source.draftId,
      plannedSourceVersion: source.version,
      activityChanges: review.proposals
        .filter(
          (candidate) =>
            (candidate.type === row.activityType ||
              (candidate.type === 'planting' && row.activityType === 'transplant')) &&
            candidate.bedId === row.bedId &&
            candidate.areaId === row.areaId,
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
    } as unknown as FixtureTask;
  });
  (data.tasks ??= []).push(...scheduled);
  return clone(scheduled);
};

export const recordDraftActivity: typeof Real.recordDraftActivity = async (
  reviewed,
  { row, details, actual },
  request,
) => {
  const data = fixture();
  // The database replays a recording it has a receipt for: the activity it completed, and its record.
  const receipt = data.tasks?.find((task) => task.id === data.recordReceipts?.[request]);
  if (receipt) return completeActivity(receipt, details, request, { actual });
  const tasks = [...(data.tasks ?? [])];
  const planWrites = [...(data.planWrites ?? [])];
  let scheduled: string | undefined;
  try {
    const [task] = await scheduleDraftActivities(reviewed, [{ ...row, plannedDate: details.date }], request);
    scheduled = task.id;
    const completion = await completeActivity(task, details, request, { actual });
    (data.recordReceipts ??= {})[request] = task.id;
    return completion;
  } catch (problem) {
    // An answer lost after the work was done leaves it done, with its receipt; any other failure keeps nothing.
    const done = data.tasks?.find((task) => task.id === scheduled);
    if (done?.status === 'completed') (data.recordReceipts ??= {})[request] = done.id;
    else {
      data.tasks = tasks;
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
