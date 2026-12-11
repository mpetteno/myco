import { groundApplication } from '../ground-work/groundWork';
import { isSeedbedPlanType } from '../seedbed/recordedSeedbed';
import type { Translator } from '../../shared/i18n/i18n';
import { activityKey, activitySuggestions, areaPreparationItem, matchesActivityScope, preparationAreaWork, scopeAreas, scopedSeedbed } from './draftActivityPlan';
import type { ActivityReview, Suggestion } from './draftActivityPlan';
import { readDraftPlan, writeDraftPlan } from './draftPlanStorage';
import type { SavedPlanRow } from './draftPlanStorage';
import type { DraftSource, PlannedTask } from './gardenTimeline';
import { greenManureArea } from './greenManurePlan';
import { unplanDraftActivity } from './timelineRepository';

export async function returnDraftActivity(source: DraftSource, review: ActivityReview, task: PlannedTask,
  userId: string, t: Translator, openRows: SavedPlanRow[] = []) {
  const { garden, draftId } = source;
  if (!draftId || task.status !== 'planned' || task.gardenId !== garden.id || task.sourceDraftId !== draftId) {
    throw new Error(t('timeline.plannedActivityChanged'));
  }
  if (review.recorded) throw new Error(t('timeline.draftVersionRecorded'));

  const nextReview = { ...review, related: review.related.filter(row => row.id !== task.id) };
  const proposals = activitySuggestions(garden, nextReview);

  const target: Suggestion = {
    type: task.activityType, bedId: task.bedId, areaId: task.areaId, seedbedPlan: task.seedbedPlan, groundWork: task.groundWork,
  };
  const scheduled = review.related.find(row => row.id === task.id);
  const areaRemoval = review.bedPreparationAreaChanges && scheduled?.changes?.some(change => change.facet === 'area' && change.after === null
    || review.replacementAreaPreparation && change.facet === 'prepare-area');
  const suggestion = task.greenManureCut ? undefined : proposals.find(proposal => matchesActivityScope(proposal, target))
    ?? (areaRemoval ? proposals.find(proposal => proposal.preparationAreaChanges && proposal.bedId === task.bedId &&
      scheduled?.changes?.every(change => proposal.changes?.some(candidate => JSON.stringify(candidate) === JSON.stringify(change)))) : undefined);
  if (task.groundWork && !suggestion) throw new Error(t('ground.unplanMissing'));

  const bed = garden.beds.find(bed => bed.id === task.bedId);
  const scope = suggestion ?? (task.greenManureCut ? task
    : { bedId: bed?.id, areaId: bed && scopeAreas(bed).includes(task.areaId ?? '') ? task.areaId : undefined });
  const saved = readDraftPlan(userId, source);
  const pairedCut = suggestion && greenManureArea(garden, suggestion)
    ? [...openRows, ...saved].find(row => row.greenManureCut?.sowingId === task.id) : undefined;
  const application = groundApplication(task.groundWork?.work);
  const anchor = task.groundWork?.anchor;
  const areaWork = suggestion?.preparationAreaChanges ? preparationAreaWork(suggestion, garden, review.base, t) : [];
  const workItems = areaWork.length ? [
    ...areaWork.map(item => ({ ...item, done: task.workItems?.some(old => old.text === item.text && old.done) ?? false })),
    ...task.workItems?.filter(item => !areaPreparationItem(item) && !areaWork.some(row => row.text === item.text)) ?? [],
  ].slice(0, suggestion?.preparationFor && !application ? 99 : 100) : task.workItems;
  const restored: Omit<SavedPlanRow, 'activityKey'> = {
    id: task.id, activityType: suggestion?.type ?? task.activityType, bedId: scope.bedId ?? '', areaId: scope.areaId,
    groundWorkId: suggestion?.ground?.id,
    preparation: suggestion?.preparationFor ? application
      ? { productId: application.productId, amount: String(task.groundWork?.total ?? application.dose.amount), unit: application.dose.unit }
      : { tillOnly: true } : undefined,
    anchorChoice: anchor ? anchor.taskId ?? 'manual' : undefined,
    anchorDate: anchor?.date,
    plannedDate: task.plannedDate, title: task.title, notes: task.notes, workRecap: task.workRecap,
    workItems: suggestion?.preparationFor && !application && !workItems?.some(item => item.id === 'feed')
      ? [...workItems ?? [], { id: 'feed', text: t('phase.feed'), done: false }] : workItems,
    greenManureCut: task.greenManureCut && { profile: task.greenManureCut.profile, sowingId: task.greenManureCut.sowingId,
      nextCropDate: task.greenManureCut.nextCropDate },
    greenManureDraft: pairedCut?.greenManureCut ? { profile: pairedCut.greenManureCut.profile,
      cutDate: pairedCut.plannedDate, nextCropDate: pairedCut.greenManureCut.nextCropDate,
      cutDetails: { title: pairedCut.title, notes: pairedCut.notes, workRecap: pairedCut.workRecap, workItems: pairedCut.workItems } } : undefined,
  };
  const entry = { ...restored, activityKey: suggestion && activityKey(suggestion) };
  const keep = (row: SavedPlanRow) => row.id !== restored.id && (!entry.activityKey || entry.activityKey !== row.activityKey);
  // A planned task hides its cached draft fields. Save them before making the calendar write.
  try { writeDraftPlan(userId, source, [...saved.filter(keep), entry]); }
  catch { throw new Error(t('timeline.draftPlanStorageFailed')); }
  await unplanDraftActivity(source, task);

  const seedbedPlan = isSeedbedPlanType(task.activityType)
    ? suggestion?.seedbedPlan ?? scopedSeedbed(garden, task.activityType, scope) : undefined;
  return { review: nextReview, proposals, row: { ...restored, suggestion, seedbedPlan }, keep, pairedCut };
}
