/*
 * What a plan draft shows on every render: the view planView works out from the rows and the
 * review, the references and amendment data it reads, and where the planner stands. Nothing is
 * stored here.
 */

import { useMemo } from 'react';

import { planView } from '@/domain/activities/planView';
import type { PlanViewInput } from '@/domain/activities/planView';
import { datesKept, hasSuggestedDates, suggestedDates } from '@/domain/activities/suggestedDates';
import { transplantCandidates } from '@/domain/seedbed/recordedSeedbed';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { useProductCatalogue } from '@/features/catalogue/products/hooks/useProductCatalogue';
import { usePlanningReferences } from '@/features/planning/hooks/usePlanningReferences';
import type { PlanRunner } from '@/features/planning/hooks/usePlanRunner';
import type { PlanCards, PlanInputs, PlanModelState, PlanViewState } from '@/features/planning/types/draftPlan';
import { useI18n } from '@/shared/i18n/I18nProvider';

import { useAmendmentHistory } from './useAmendmentHistory';

type PlanState = PlanInputs & PlanModelState & Pick<PlanRunner, 'busy'> & PlanCards;

/** The plan as the planner shows it. With a focus, the rows of the other activities are hidden but still count. */
export function usePlanView(plan: PlanState): PlanViewState {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const reference = usePlanningReferences();
  const { garden, activityFocus, stagedRemovals } = plan;
  // Kept by hand: it sums the seedbed of every bed.
  const transplantOptions = useMemo(() => transplantCandidates(garden.beds), [garden.beds]);
  const input: PlanViewInput = {
    source: plan.source,
    review: plan.review,
    proposals: plan.proposals,
    garden,
    seedbedChanges: plan.seedbedChanges,
    rows: plan.editedRows,
    removed: stagedRemovals.map(({ row }) => row),
    removedStoredKeys: plan.removedStoredRowKeys,
    // The rows saved with the draft give the hidden rows their details.
    focus: activityFocus ? { defaults: plan.hiddenDefaultRows, stored: plan.stored.rows } : undefined,
    references: { data: reference.references, loaded: !reference.loading },
    transplantOptions,
    today: plan.today,
    language: { t, locale, display },
  };
  const view = planView(input);
  const amendments = view.amendmentScopes.size > 0;
  const amendmentCatalogue = useProductCatalogue({ enabled: amendments });
  const amendmentHistory = useAmendmentHistory(garden.id, amendments);
  const hasRemovals = stagedRemovals.length > 0;
  const disabled = plan.busy || !!plan.pendingRefresh || plan.reviewRefreshNeeded;

  return {
    ...view,
    suggestedDatesOffered: !activityFocus && hasSuggestedDates(view),
    suggestedDatesKept: datesKept(plan.editedRows, plan.suggestedDates),
    takeSuggestedDates: () => plan.edit({ type: 'suggestedDatesUsed', dates: suggestedDates(input) }),
    reference,
    amendmentCatalogue,
    amendmentHistory,
    hasRemovals,
    needsDraftSave: hasRemovals || plan.seedbedEdited,
    disabled,
    // Seedbed changes do not stop an unplan; a staged removal does.
    unplanDisabled: disabled || hasRemovals,
    staleFocus: !!activityFocus && !plan.focusedProposals.length,
  };
}
