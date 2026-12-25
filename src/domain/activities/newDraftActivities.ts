/*
 * How the planner makes a row from a proposal of the review: its title, the work it
 * lists, and the row itself. Titles and work are words, so each function is given the
 * language to write them in. A green manure sowing with a cut planned carries that cut
 * as a second row, which is derived from the sowing and never stored on its own.
 */

import type { CatalogueText } from '@/domain/catalogue/catalogueTranslation';
import { isSeedbedActivityType } from '@/domain/seedbed/recordedSeedbed';
import type { TranslationKey, Translator } from '@/shared/i18n/i18n';

import { activityTypeLabels } from './activities';
import { activityAreaLabel, proposalInstructions } from './activityProposals';
import type { ActivityReview, ActivityToSchedule, ActivityProposal } from './activityProposals';
import { activityTitle, isPreparationActivity } from './activityTitle';
import { generateActivityWork, MAX_WORK_ITEM_LENGTH, MAX_WORK_ITEMS, MAX_WORK_RECAP_LENGTH } from './activityWork';
import type { ActivityWork } from './activityWork';
import { composterTitle } from './composterWork';
import { cutRowId } from './draftActivities';
import type { DraftActivity, SavedDraftActivity } from './draftActivities';
import type { DraftSource } from './drafts';
import { greenManureArea, greenManureCutWork } from './greenManurePlan';

/** The draft and the review of it that a row is written for. */
export type PlanInput = { readonly source: DraftSource; readonly review: ActivityReview };

/** The language rows are written in: interface text, number format and catalogue names. */
export type PlanLanguage = { readonly t: Translator; readonly locale: string; readonly display: CatalogueText };

type TitledActivity = ActivityProposal & { readonly greenManureCut?: ActivityToSchedule['greenManureCut'] };

/** The work of a new row: the review's instructions when it has some, else generated work. Seedbed rows list none. */
export function rowWork(
  proposal: ActivityProposal,
  { source, review }: PlanInput,
  language: PlanLanguage,
): ActivityWork {
  const instructions = proposalInstructions(proposal, source.garden, review.base, language);
  if (instructions.length)
    return {
      workRecap: instructions.join('\n').slice(0, MAX_WORK_RECAP_LENGTH),
      workItems: instructions
        .slice(0, MAX_WORK_ITEMS)
        .map((text) => ({ id: crypto.randomUUID(), text: text.slice(0, MAX_WORK_ITEM_LENGTH), done: false })),
    };
  return isSeedbedActivityType(proposal.type)
    ? { workRecap: '', workItems: [] }
    : generateActivityWork(
        source.garden,
        { bedId: proposal.bedId ?? '', activity: proposal.type, areaId: proposal.areaId },
        language,
      );
}

/** The row with what was saved for it. The activity, the place and the crop stay the row's own. */
export function withDraftDetails(row: DraftActivity, saved: SavedDraftActivity): DraftActivity {
  const {
    activityKey: _key,
    activityType: _type,
    bedId: _bed,
    areaId: _area,
    transplantCropKey: _crop,
    ...fields
  } = saved;
  return { ...row, ...fields };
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

// What the row does: cutting or sowing a green manure has its own name.
function activityNameKey(activity: TitledActivity, garden: DraftSource['garden']): TranslationKey {
  if (activity.greenManureCut) return 'greenManure.cut';
  if (greenManureArea(garden, activity)) return 'greenManure.sow';
  return activityTypeLabels[activity.type];
}

// A row's title: what is done, the composter or the crop when there is exactly one, and where. A sowing with a crop and preparation of a bed name no area.
function rowTitle(activity: TitledActivity, context: PlanInput, { t, display }: PlanLanguage): string {
  if (activity.type === 'composter') return composterTitle(activity.changes?.[0], { t });
  const {
    source: { garden },
    review,
  } = context;
  const crop =
    (activity.type === 'seedbed_sowing' || activity.transplantCropKey || activity.transplantBatch) &&
    activity.seedbedLines?.length === 1
      ? display.crop(activity.seedbedLines[0].crop)
      : undefined;
  const name = t(activityNameKey(activity, garden));
  const scoped = activity.type !== 'seedbed_sowing' || !crop;
  const area = activity.bedId ? activityAreaLabel(garden, review.base, activity, t) : t('activity.wholeGarden');
  const omitArea = !!activity.bedId && isPreparationActivity(activity.type);
  return activityTitle(name, crop, scoped && !omitArea ? area : undefined);
}
