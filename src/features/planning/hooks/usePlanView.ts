/*
 * What a plan draft shows on every render: the view planView works out from the rows and the
 * review, the references it reads, the base dressing of its rows, and where the planner stands. Nothing is
 * stored here.
 */

import { useMemo } from 'react';

import { rowProposal } from '@/domain/activities/draftActivities';
import type { DraftActivity } from '@/domain/activities/draftActivities';
import { transplantWork } from '@/domain/activities/newDraftActivities';
import { holeFedCrops, withLastLine } from '@/domain/activities/plantingHole';
import { planView } from '@/domain/activities/planView';
import type { PlanViewInput } from '@/domain/activities/planView';
import { datesKept, hasSuggestedDates, suggestedDates } from '@/domain/activities/suggestedDates';
import { standingCrops } from '@/domain/calendar/careStanding';
import { plantingDayCare, plantingDayCareLine } from '@/domain/calendar/plantingDayCare';
import { transplantCandidates } from '@/domain/seedbed/recordedSeedbed';
import { useCareGarden } from '@/features/calendar/hooks/useCareGarden';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { usePlanningReferences } from '@/features/planning/hooks/usePlanningReferences';
import type { PlanRunner } from '@/features/planning/hooks/usePlanRunner';
import type { PlanCards, PlanInputs, PlanModelState, PlanViewState } from '@/features/planning/types/draftPlan';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { formatList } from '@/shared/i18n/lists';

import { useDressings } from './useDressings';

type PlanState = PlanInputs & PlanModelState & Pick<PlanRunner, 'busy'> & PlanCards;

/** The plan as the planner shows it. */
export function usePlanView(plan: PlanState): PlanViewState {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const reference = usePlanningReferences();
  // The garden as last recorded says when the crops that already stand were planted, for the mulch they are advised.
  const { garden, stagedRemovals } = plan;
  const recorded = useCareGarden(garden);
  // Kept by hand: it sums the seedbed of every bed.
  const transplantOptions = useMemo(() => transplantCandidates(garden.beds), [garden.beds]);
  const input: PlanViewInput = {
    source: plan.source,
    review: plan.review,
    proposals: plan.proposals,
    garden,
    seedbedChanges: plan.seedbedChanges,
    rows: plan.editedRows,
    references: { data: reference.references, loaded: !reference.loading },
    transplantOptions,
    today: plan.today,
    language: { t, locale, display },
    standing: recorded ? standingCrops(recorded.beds, recorded.activities) : undefined,
  };
  const view = planView(input);
  const dressed = { gardenId: garden.id, rows: view.rowsWithCuts, scopes: view.amendmentScopes, today: plan.today };
  const dressings = useDressings(dressed, reference);
  const unneeded = new Set(
    view.rowsWithCuts
      .filter((row) => row.proposal?.dressedAreas && dressings.plans.get(row.id)?.lines.length === 0)
      .map(({ id }) => id),
  );
  // The work of a row as it is shown and sent: the plants a transplant takes now, and what the catalogue, read
  // after the plan, adds to it: the feed of the planting hole and the care of the planting day.
  function workItemsFor(row: DraftActivity) {
    const language = { t, locale, display };
    const activity = rowProposal(row);
    const crops = holeFedCrops(activity, garden, reference.references);
    const count = view.positionPlans.get(row.id)?.batch.positions.length ?? 0;
    const planted = transplantWork(row, count, { garden, ...language });
    const names = formatList(crops.map(display.crop), locale);
    const hole = crops.length ? [{ key: 'planting-hole', text: t('work.plantingHole', { crops: names }) }] : [];
    const care = plantingDayCare(activity, { garden, day: row.plannedDate || undefined }, reference.references);
    const lines = [...(planted ? [planted] : []), ...hole, ...care.map((line) => plantingDayCareLine(line, language))];
    return lines.reduce((workItems, line) => withLastLine({ ...row, workItems }, line), row.workItems ?? []);
  }
  const needed = ({ id }: { id: string }) => !unneeded.has(id);
  const hasRemovals = stagedRemovals.length > 0;
  const disabled = plan.busy || !!plan.pendingRefresh || plan.reviewRefreshNeeded;

  return {
    ...view,
    unneeded,
    workItemsFor,
    calendar: view.calendar.filter(({ item }) => needed(item)),
    scheduleRows: view.scheduleRows.filter(needed),
    suggestedDatesOffered: hasSuggestedDates(view, unneeded),
    suggestedDatesKept: datesKept(plan.editedRows, plan.suggestedDates),
    takeSuggestedDates: () => plan.edit({ type: 'suggestedDatesUsed', dates: suggestedDates(input, unneeded) }),
    reference,
    dressings,
    hasRemovals,
    needsDraftSave: hasRemovals || plan.seedbedEdited,
    disabled,
    // Seedbed changes do not stop an unplan; a staged removal does.
    unplanDisabled: disabled || hasRemovals,
  };
}
