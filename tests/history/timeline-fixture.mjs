import { outcomeLayout } from '../../src/features/garden-timeline/plantOutcomes.ts';
import { plantSelectionKey } from '../../src/features/planting/plantingPlan.ts';
import { isSeedbedPlanType, seedbedPlanLines } from '../../src/features/seedbed/recordedSeedbed.ts';

const f = () => globalThis.__editorFixture;
const clone = (value) => structuredClone(value);
export const timelineError = (error) => (error instanceof Error ? error : new Error('Timeline failed'));
export const listDrafts = async () => {
  await f().draftListLoad?.();
  return clone(f().drafts ?? []);
};
export const loadTimelineWork = async () => {
  await f().timelineLoad?.();
  return {
    tasks: clone(f().tasks ?? []),
    events: clone((f().historyEvents ?? []).map((event) => ({ ...event, deleted: false }))),
    planningAvailable: true,
  };
};
export const loadDraft = async (id) => {
  await f().draftLoad?.(id);
  return clone(f().drafts.find((value) => value.id === id));
};
export const saveDraft = async (gardenId, id, version, title, document, request) => {
  await f().draftSave?.();
  f().draftWrites ??= [];
  f().draftWrites.push(clone({ gardenId, id, version, title, document, request }));
  const previous = f().drafts?.find((value) => value.id === id);
  if (previous && previous.version !== version) throw Error('Draft changed');
  const saved = {
    gardenId,
    id,
    title,
    createdBy: previous ? previous.createdBy : 'owner-a',
    creatorLabel: previous?.creatorLabel,
    createdAt: previous?.createdAt ?? '2026-11-24T12:00:00Z',
    document: clone(document),
    version: (version ?? 0) + 1,
    updatedAt: '2026-11-24',
  };
  f().drafts = [...(f().drafts ?? []).filter((value) => value.id !== id), saved];
  return clone(saved);
};
export const removeDraft = async (current) => {
  f().drafts = f().drafts.filter((value) => value.id !== current.id);
};
export const setDraftClosed = async (current, closed) => {
  const draft = f().drafts.find((value) => value.id === current.id);
  const activities = f().tasks.filter((value) => value.sourceDraftId === draft.id);
  if (
    closed &&
    (!activities.some((value) => value.status === 'completed') ||
      activities.some((value) => value.status === 'planned'))
  ) {
    throw Error('Complete the draft activities before closing');
  }
  draft.closedAt = closed ? new Date().toISOString() : undefined;
  return clone(draft);
};
export const loadPlannedTask = async (id) => clone(f().tasks.find((value) => value.id === id));
export const unplanDraftActivity = async (source, current) => {
  const task = f().tasks.find((task) => task.id === current.id);
  if (await isDraftVersionRecorded(source)) throw Error('Draft version recorded');
  if (!task) return;
  if (task.sourceDraftId !== source.draftId || task.status !== 'planned' || task.version !== current.version)
    throw Error('Plan changed');
  await f().unplanSave?.();
  f().tasks = f().tasks.filter((task) => task.id !== current.id);
  await f().unplanResponse?.();
};
export const revisePlan = async (current, details, request, cancel = false) => {
  const task = f().tasks.find((value) => value.id === current.id);
  if (task?.status !== 'planned' || task.version !== current.version) throw Error('Plan changed');
  f().reviseWrites ??= [];
  f().reviseWrites.push(clone({ current, details, request, cancel }));
  const saved = {
    ...clone(current),
    ...clone(details),
    version: current.version + 1,
    status: cancel ? 'cancelled' : 'planned',
  };
  f().tasks = f().tasks.map((value) => (value.id === saved.id ? saved : value));
  return clone(saved);
};
export async function reviseTransplantBatch(current, batch, date, request) {
  const task = f().tasks.find((value) => value.id === current.id);
  if (task?.status !== 'planned' || task.version !== current.version) throw Error('Plan changed');
  const saved = {
    ...task,
    transplantBatch: clone(batch),
    plannedDate: date,
    version: task.version + 1,
    activityChanges: task.activityChanges.map((change) => ({ ...change, transplantBatch: clone(batch) })),
  };
  f().reviseWrites ??= [];
  f().reviseWrites.push({ current, batch, date, request });
  f().tasks = f().tasks.map((value) => (value.id === saved.id ? saved : value));
  return clone(saved);
}
function addSeedbedEvent(event) {
  f().seedbedEvents ??= [];
  f().seedbedEvents.push({ ...event, order: f().seedbedEvents.length + 1 });
}
export const completePlan = async (current, details, request, actual) => {
  await f().completionSave?.();
  f().completionWrites ??= [];
  f().completionWrites.push(clone({ current, details, request, actual }));
  const seedbed = isSeedbedPlanType(current.activityType);
  const sowing = current.activityType === 'seedbed_sowing';
  const event = {
    id: request,
    gardenId: current.gardenId,
    kind: current.bedId ? 'bed' : 'layout',
    bedId: current.bedId || undefined,
    status: 'completed',
    order: (f().historyEvents?.length ?? 0) + 1,
    sourceVersion: 1,
    eventVersion: 1,
    recordedAt: '2026-11-24',
    ...details,
    title: current.title,
    document: clone(current.plannedSnapshot),
  };
  const completedPositions = current.transplantBatch ? actual[0].positions : undefined;
  if (completedPositions) {
    const previous = recordedLayout(current.gardenId, details.date)?.document;
    const currentArea = previous?.beds
      .find((bed) => bed.id === current.bedId)
      ?.areaPlan?.areas.find((area) => area.id === current.areaId);
    const area = event.document.beds
      .find((bed) => bed.id === current.bedId)
      .areaPlan.areas.find((area) => area.id === current.areaId);
    area.occupiedPlantPositions = [...(currentArea?.occupiedPlantPositions ?? []), ...completedPositions].sort();
  }
  const changesLayout = !sowing && (!current.draftActivity || current.recordsLayout);
  if (changesLayout) f().historyEvents = [...(f().historyEvents ?? []), event];
  const usesStock =
    actual?.[0]?.seedbedCount === undefined
      ? current.transplantBatch?.source !== 'external'
      : actual[0].seedbedCount > 0 || actual[0].lost > 0 || actual[0].discarded > 0;
  if (seedbed && usesStock)
    addSeedbedEvent({
      id: request,
      taskId: current.id,
      layoutEventId: sowing ? undefined : event.id,
      date: details.date,
      notes: details.notes,
      kind: current.activityType,
      changes: current.seedbedPlan.map((line, index) => ({
        plant: line.plant,
        area: sowing ? undefined : line.sources[0],
        sown: sowing ? actual[index].actual : 0,
        transplanted: sowing ? 0 : (actual[index].seedbedCount ?? actual[index].actual),
        lost: actual[index].lost,
        discarded: actual[index].discarded,
      })),
    });
  const saved = {
    ...current,
    status: 'completed',
    completionEventId: changesLayout ? event.id : undefined,
    completedDate: details.date,
    version: current.version + 1,
    ...(completedPositions
      ? { completedTransplantPositions: completedPositions, completedTransplantSeedbedCount: actual[0].seedbedCount }
      : {}),
  };
  f().tasks = f().tasks.map((value) => (value.id === saved.id ? saved : value));
  return clone(saved);
};
export const loadRecordedSeedbed = async (gardenId) => {
  await f().seedbedLoad?.();
  return clone((f().seedbedEvents ?? []).filter((event) => !event.gardenId || event.gardenId === gardenId));
};
export const recordSeedbedAdjustment = async (gardenId, requestId, details) => {
  const plant = f()
    .seedbedEvents.flatMap((event) => event.changes)
    .find((change) => plantSelectionKey(change.plant) === details.cropKey).plant;
  const task = {
    id: requestId,
    gardenId,
    bedId: '',
    status: 'completed',
    version: 1,
    order: f().tasks.length + 1,
    plannedDate: details.date,
    completedDate: details.date,
    completedNotes: details.notes,
    notes: details.notes,
    title: details.title,
    activityType: `seedbed_${details.kind}`,
  };
  addSeedbedEvent({
    id: requestId,
    gardenId,
    taskId: task.id,
    date: details.date,
    notes: details.notes,
    kind: details.kind,
    changes: [
      {
        plant,
        sown: 0,
        transplanted: 0,
        lost: details.kind === 'loss' ? details.count : 0,
        discarded: details.kind === 'discard' ? details.count : 0,
      },
    ],
  });
  f().tasks.push(task);
  return clone(task);
};
function recordedLayout(gardenId, date) {
  return (f().historyEvents ?? [])
    .filter((event) => event.gardenId === gardenId && event.date <= date && !event.deleted)
    .sort((a, b) => a.date.localeCompare(b.date) || a.order - b.order)
    .at(-1);
}

export async function recordPlantOutcome(layout, bedId, outcome, id, title) {
  await f().outcomeSave?.();
  const document = clone(layout.document);
  const bed = document.beds.find((bed) => bed.id === bedId);
  const { points } = outcomeLayout(bed, outcome.areaId);
  const selected = new Set(outcome.groups.flatMap((group) => group.positions));
  const groups = outcome.groups.map((group) => ({
    plant: points.find((point) => group.positions.includes(point.positionId)).plant,
    count: group.positions.length,
    weightGrams: group.weightGrams,
  }));
  const area = bed.areaPlan.areas.find((area) => area.id === outcome.areaId);
  if (outcome.kind !== 'picked')
    area.occupiedPlantPositions = points
      .filter((point) => !selected.has(point.positionId))
      .map((point) => point.positionId);
  const date = new Date().toLocaleDateString('sv-SE');
  const event = {
    id,
    title,
    document,
    date,
    bedId,
    notes: outcome.notes,
    gardenId: layout.gardenId,
    kind: 'bed',
    status: 'completed',
    order: f().historyEvents.length + 1,
    eventVersion: 1,
    sourceVersion: 1,
    recordedAt: date,
    plantOutcome: { areaId: outcome.areaId, kind: outcome.kind, occurredOn: outcome.occurredOn, groups },
  };
  f().historyEvents.push(event);
  return clone(event);
}

export const recordDraft = async (source, details, bedId, id, request) => {
  const composters = recordedLayout(source.garden.id, details.date)?.document.composters;
  const event = {
    id,
    gardenId: source.garden.id,
    kind: bedId ? 'bed' : 'layout',
    bedId: bedId || undefined,
    status: 'completed',
    order: (f().historyEvents?.length ?? 0) + 1,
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
  };
  f().historyEvents = [...(f().historyEvents ?? []), event];
  return clone(event);
};

export async function saveActualComposters(gardenId, layout, id, { date, title, notes }, composters) {
  await f().composterSave?.();
  const existing = f().historyEvents.find((event) => event.id === id);
  if (existing) return clone(existing);
  const latest = recordedLayout(gardenId, date);
  if (latest?.id !== layout?.id || latest?.eventVersion !== layout?.version) throw Error('The current layout changed');
  const garden = f().currentGarden;
  const document = latest?.document ?? { name: garden.name, dimensions: garden.dimensions, beds: [] };
  const withoutPosition = (bins) => bins.map(({ xCm, yCm, ...bin }) => bin).sort((a, b) => a.id.localeCompare(b.id));
  const layoutOnly =
    JSON.stringify(withoutPosition(document.composters ?? [])) === JSON.stringify(withoutPosition(composters));
  const event = {
    id,
    gardenId,
    date,
    title,
    notes,
    layoutOnly,
    kind: 'layout',
    status: 'completed',
    order: f().historyEvents.length + 1,
    eventVersion: 1,
    sourceVersion: 1,
    recordedAt: date,
    document: clone({ ...document, composters }),
  };
  f().historyEvents.push(event);
  return clone(event);
}

export async function loadFillReadings(gardenId, binId, day) {
  const readings = (f().fillReadings ?? []).filter(
    (item) => item.gardenId === gardenId && item.binId === binId && item.recordedAt.slice(0, 10) <= day,
  );
  return { readings: clone(readings), hasMore: false };
}

export async function recordFillReading(gardenId, binId, layout, expected, requestId, percent) {
  f().fillWrites ??= [];
  f().fillWrites.push({ gardenId, binId, layout, expected, requestId, percent });
  const reading = {
    id: requestId,
    gardenId,
    binId,
    percent,
    recordedAt: new Date().toISOString(),
    order: (f().fillReadings?.length ?? 0) + 1,
  };
  f().fillReadings = [reading, ...(f().fillReadings ?? [])];
  return clone(reading);
}

export const isDraftVersionRecorded = async (source) =>
  !!source.draftId &&
  f().historyEvents.some(
    (event) =>
      event.gardenId === source.garden.id &&
      event.sourceDraftId === source.draftId &&
      event.sourceDraftVersion === source.version &&
      event.kind === 'layout' &&
      !event.plannedDate &&
      !event.deleted,
  );

export const reviewDraftActivities = async (source, today) => {
  const latest = (f().historyEvents ?? [])
    .filter((event) => event.date <= today)
    .sort((a, b) => a.date.localeCompare(b.date) || a.order - b.order)
    .at(-1);
  const base = latest?.document ?? { beds: [], dimensions: source.garden.dimensions, name: source.garden.name };
  const configured = f().activityProposals;
  const proposals =
    (typeof configured === 'function' ? configured(source) : configured) ??
    source.garden.beds.flatMap((bed) => {
      const old = base.beds.find((value) => value.id === bed.id);
      return old?.xCm === bed.xCm && old?.yCm === bed.yCm
        ? []
        : [
            {
              type: 'layout',
              bedId: bed.id,
              changes: [{ facet: 'bed', bed: bed.id, area: null, after: bed }],
            },
          ];
    });
  const related = f()
    .tasks.filter(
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
      seedbedPlan: task.seedbedPlan,
      greenManureCut: task.greenManureCut,
      sourceVersion: task.plannedSourceVersion,
      completedDate: task.completedDate,
      transplantCropKey: task.transplantCropKey,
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
    transplantReservations: f()
      .tasks.filter((task) => task.activityType === 'transplant' && task.status === 'planned')
      .map((task) => ({ id: task.id, bedId: task.bedId, areaId: task.areaId, changes: task.activityChanges })),
  });
};
export const scheduleDraftActivities = async (source, today, review, rows, request) => {
  await f().planSave?.();
  const garden = f().drafts.find((value) => value.id === source.draftId).document;
  const { name, dimensions, beds } = garden;
  const manureSowings = new Map();
  const scheduled = rows.map((row) => {
    const id = crypto.randomUUID();
    const bed = beds.find((bed) => bed.id === row.bedId);
    f().planWrites ??= [];
    f().planWrites.push(clone({ source, details: row, id, request }));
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
      areaNumber: row.areaId ? bed.areaPlan.areas.findIndex((area) => area.id === row.areaId) + 1 : undefined,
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
          (candidate.changes ?? []).map((change) =>
            row.transplantBatch && change.facet === 'crop'
              ? {
                  ...change,
                  facet: 'transplant-positions',
                  cropKey: row.transplantBatch.cropKey,
                  transplantBatch: row.transplantBatch,
                }
              : row.transplantCropKey && change.facet === 'crop'
                ? { ...change, facet: 'transplant-crop', cropKey: row.transplantCropKey }
                : change,
          ),
        ),
    };
  });
  f().tasks.push(...scheduled);
  return clone(scheduled);
};

export async function recordDraftActivity(source, today, review, row, details, request, actual) {
  const tasks = [...f().tasks];
  const planWrites = [...(f().planWrites ?? [])];
  try {
    const [task] = await scheduleDraftActivities(
      source,
      today,
      review,
      [{ ...row, plannedDate: details.date }],
      request,
    );
    return await completePlan(task, details, request, actual);
  } catch (problem) {
    f().tasks = tasks;
    f().planWrites = planWrites;
    throw problem;
  }
}
