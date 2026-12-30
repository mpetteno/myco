/*
 * How the planner makes a row from a proposal of the review: its title, the work it
 * lists, and the row itself. Titles and work are words, so each function is given the
 * language to write them in. A green manure sowing with a cut planned carries that cut
 * as a second row, which is derived from the sowing and never stored on its own.
 */

import type { CatalogueText } from '@/domain/catalogue/catalogueTranslation';
import type { GardenDocument, SavedGarden } from '@/domain/gardens/gardenDocument';
import { areaPlanFromBed } from '@/domain/layout/areaPlan';
import type { AreaScope, PlanArea } from '@/domain/layout/areaPlan';
import { cropSelectionKey } from '@/domain/layout/cropSnapshot';
import { patternComponents } from '@/domain/layout/rowPattern';
import { isSeedbedActivityType } from '@/domain/seedbed/recordedSeedbed';
import type { TranslationKey, Translator } from '@/shared/i18n/i18n';
import { sameData } from '@/shared/types/sameData';

import { activityTypeLabels } from './activities';
import { clearsCrop, clearsMulch, removedPositions, removesPlants } from './activityOrder';
import { sharedAreas, workAreaNumbers, writtenAreaLabel, writtenScopeLabel } from './activityProposals';
import type { ActivityReview, ActivityToSchedule, ActivityProposal } from './activityProposals';
import { activityTitle, isPreparationActivity } from './activityTitle';
import { generateActivityWork, wholeCropWork, workOf } from './activityWork';
import type { ActivityWork } from './activityWork';
import { composterTitle } from './composterWork';
import { sownCrop } from './cropSowing';
import { cutRowId, positionCropKey, rowProposal } from './draftActivities';
import type { DraftActivity, SavedDraftActivity } from './draftActivities';
import type { DraftSource } from './drafts';
import { greenManureArea, greenManureCutWork } from './greenManurePlan';
import { layerMaterial, mulchLayer } from './mulchLayers';
import { proposalWork } from './proposalWork';
import { TRANSPLANT_STEP, TURN_STEP, currentWork } from './workItems';
import type { WorkLine } from './workItems';

/** The draft and the review of it that a row is written for. */
export type PlanInput = { readonly source: DraftSource; readonly review: ActivityReview };

/** The language rows are written in: interface text, number format and catalogue names. */
export type PlanLanguage = { readonly t: Translator; readonly locale: string; readonly display: CatalogueText };

// The work named after the crop of its area: what puts it there, and the mulch around it.
const areaCropTypes: ReadonlySet<ActivityProposal['type']> = new Set(['planting', 'transplant', 'mulch']);

type TitledActivity = ActivityProposal & { readonly greenManureCut?: ActivityToSchedule['greenManureCut'] };

/** The work of a new row: the steps of its proposal, else what its areas ask for. Seedbed rows list none. */
export function rowWork(
  proposal: ActivityProposal,
  { source, review }: PlanInput,
  language: PlanLanguage,
): ActivityWork {
  const documents = { garden: source.garden, base: review.base };
  const lines = proposalWork(proposal, documents, language);
  if (lines.length || isSeedbedActivityType(proposal.type))
    return workOf(lines, workAreaNumbers(documents.garden, documents.base, proposal));
  const { type, bedId = '', areaId } = proposal;
  const target = {
    bedId,
    activity: type,
    areaId,
    areaIds: sharedAreas(proposal),
    layer: mulchLayer(proposal)?.number,
    cropKey: sownCrop(proposal),
  };
  return generateActivityWork(source.garden, target, language);
}

/** The row with what was saved for it, and the lines of its work as the plan writes them now. The activity, the place and the crop stay the row's own. */
export function withDraftDetails(row: DraftActivity, saved: SavedDraftActivity): DraftActivity {
  const {
    activityKey: _key,
    activityType: _type,
    bedId: _bed,
    areaId: _area,
    transplantCropKey: _crop,
    ...fields
  } = saved;
  return withCurrentWork({ ...row, ...fields }, row);
}

/**
 * The row with the lines the plan writes now, as `written` for it anew. Its title stays its own, as
 * the numbers of its areas are put in when it is shown; the title of a turn or of a mulch layer is
 * written anew, as it counts those there are. A row that is up to date is the same row.
 */
export function withCurrentWork(
  row: DraftActivity,
  written: Pick<DraftActivity, 'workItems' | 'title'>,
): DraftActivity {
  const workItems = currentWork(row, written.workItems ?? []);
  const counted = row.proposal?.turn ?? (row.proposal && mulchLayer(row.proposal));
  const title = counted ? written.title : row.title;
  return title === row.title && sameData(workItems, row.workItems ?? []) ? row : { ...row, title, workItems };
}

/** A new, undated row for a proposal. An `automatic` row keeps the proposal, which marks it as proposed by the review. */
export function draftActivityFromProposal(
  proposal: ActivityProposal,
  { automatic }: { readonly automatic: boolean },
  context: PlanInput,
  language: PlanLanguage,
): DraftActivity {
  return {
    id: crypto.randomUUID(),
    proposal: automatic ? proposal : undefined,
    activityType: proposal.type,
    bedId: proposal.bedId ?? '',
    areaId: proposal.areaId,
    seedbedLines: proposal.seedbedLines,
    transplantCropKey: proposal.transplantCropKey,
    title: rowTitle(proposal, context, language),
    notes: '',
    plannedDate: '',
    ...rowWork(proposal, context, language),
  };
}

/**
 * The crop an activity is named after, with its cultivar: the crop of its seedbed line, the only one it sows,
 * or what the draft has in the area it plants, sows or mulches. Nothing for other work, for an area without a
 * crop, and for a planting that only clears its area.
 */
export function activityCrop(
  activity: ActivityProposal,
  garden: GardenDocument,
  { t, display }: Pick<PlanLanguage, 't' | 'display'>,
): string | undefined {
  if (activity.type === 'seedbed_sowing' || activity.transplantCropKey || activity.transplantBatch)
    return activity.seedbedLines?.length === 1 ? display.crop(activity.seedbedLines[0].crop) : undefined;
  if (areaCropTypes.has(activity.type) && !clearsCrop(activity)) return areaCrop(activity, garden, { t, display });
  return undefined;
}

/** The crop that work clearing an area names: what the recorded garden has there, when the draft has none. */
export function clearedCrop(
  activity: ActivityProposal,
  base: GardenDocument,
  language: Pick<PlanLanguage, 't' | 'display'>,
): string | undefined {
  return clearsCrop(activity) || clearsMulch(activity) ? areaCrop(activity, base, language) : undefined;
}

/**
 * The instruction of a transplant into an area, for the plants it takes: a turn says which one it is, and all the
 * plants of a crop at once how they are laid out. Nothing for other work.
 */
export function transplantWork(
  row: DraftActivity,
  count: number,
  { garden, ...language }: { readonly garden: SavedGarden } & PlanLanguage,
): WorkLine | undefined {
  const { t } = language;
  const activity = rowProposal(row);
  const crop = activity.type === 'transplant' && count ? activityCrop(activity, garden, language) : undefined;
  if (!crop || !row.areaId) return undefined;
  const quantity = t('work.cropPlants', { crop, count });
  const location = writtenScopeLabel(garden, garden, row, t);
  if (activity.turn) return { key: TURN_STEP, text: t('work.turn', { ...activity.turn, quantity, location }) };
  const cropKey = positionCropKey(row) ?? '';
  const whole = wholeCropWork(garden, { bedId: row.bedId, areaId: row.areaId, cropKey }, count, language);
  return { key: TRANSPLANT_STEP, text: whole ?? t('work.plant', { quantity, location }) };
}

/** The cut a green manure sowing has planned, as a row whose id ends in `-cut`. No row without a plan. */
export function pairedCut(sowing: DraftActivity, context: PlanInput, language: PlanLanguage): DraftActivity[] {
  const plan = sowing.greenManureDraft;
  if (!plan) return [];
  const greenManureCut = { profile: plan.profile, sowingId: sowing.id, nextCropDate: plan.nextCropDate };
  const activity = { type: 'mulch' as const, bedId: sowing.bedId, areaId: sowing.areaId, greenManureCut };
  return [
    {
      id: cutRowId(sowing),
      cutParentId: sowing.id,
      activityType: 'mulch',
      bedId: sowing.bedId,
      areaId: sowing.areaId,
      title: rowTitle(activity, context, language),
      plannedDate: plan.cutDate,
      notes: '',
      ...greenManureCutWork(plan.profile, language.t),
      ...plan.cutDetails,
      greenManureCut,
    },
  ];
}

// What the row does: cutting or sowing a green manure, taking plants or mulch away and feeding the ground have their own names.
function activityNameKey(activity: TitledActivity, garden: DraftSource['garden']): TranslationKey {
  if (activity.greenManureCut) return 'greenManure.cut';
  if (greenManureArea(garden, activity)) return 'greenManure.sow';
  if (activity.dressedAreas) return 'activity.dressing';
  if (clearsCrop(activity)) return 'activity.clearCrop';
  if (removesPlants(activity)) return 'activity.removePlants';
  if (clearsMulch(activity)) return 'activity.clearMulch';
  return activityTypeLabels[activity.type];
}

function areaCrop(
  activity: ActivityProposal,
  garden: GardenDocument,
  { t, display }: Pick<PlanLanguage, 't' | 'display'>,
): string | undefined {
  const area = areaOf(activity, garden);
  if (!area || area.kind === 'unplanted') return undefined;
  const sown = sownCrop(activity);
  if (!sown || area.kind !== 'rows') return display.area(area, t);
  const component = patternComponents(area.pattern).find(({ crop }) => cropSelectionKey(crop) === sown);
  return component && display.crop(component.crop);
}

function areaOf({ bedId, areaId }: AreaScope, garden: GardenDocument): PlanArea | undefined {
  const bed = areaId ? garden.beds.find(({ id }) => id === bedId) : undefined;
  return bed && areaPlanFromBed(bed).areas.find(({ id }) => id === areaId);
}

// A row's title: what is done, the composter or the crop when it has one name, where, and which turn or layer.
// The area is written as the mark of its number. A sowing with a crop and preparation of a bed name no area.
function rowTitle(activity: TitledActivity, context: PlanInput, { t, display }: PlanLanguage): string {
  if (activity.type === 'composter') return composterTitle(activity.changes?.[0], { t });
  const {
    source: { garden },
    review,
  } = context;
  const crop = activityCrop(activity, garden, { t, display }) ?? clearedCrop(activity, review.base, { t, display });
  const name = t(activityNameKey(activity, garden), { count: removedPositions(activity).length });
  const scoped = activity.type !== 'seedbed_sowing' || !crop;
  const area = activity.bedId ? writtenAreaLabel(garden, review.base, activity, t) : t('activity.wholeGarden');
  const wholeBed = activity.type === 'mulch' && activity.bedId && !activity.areaId ? t('editor.wholeBed') : undefined;
  const omitArea = !!activity.bedId && isPreparationActivity(activity.type);
  const place = scoped && !omitArea ? (area ?? wholeBed) : undefined;
  const numbers = workAreaNumbers(garden, review.base, activity);
  return activityTitle([name, crop, place, partName(activity, garden, { t, display })], numbers);
}

// Which turn of its area a transplant is, or which layer a mulch lays. Nothing for work done at once.
function partName(
  activity: TitledActivity,
  garden: GardenDocument,
  { t, display }: Pick<PlanLanguage, 't' | 'display'>,
): string | undefined {
  if (activity.turn) return t('activity.turn', activity.turn);
  const layer = mulchLayer(activity);
  const material = layer && layerMaterial(garden, activity);
  return layer && t('mulch.layerTitle', { ...layer, material: material ? display.material(material) : '' });
}
