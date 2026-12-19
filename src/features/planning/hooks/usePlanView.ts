/*
 * What a plan draft shows on every render: the view planView works out from the rows and the
 * review, the references and amendment data it reads, and where the planner stands. Nothing is
 * stored here.
 */

import { useMemo } from 'react';

import { planView } from '@/domain/activities/planView';
import { transplantCandidates } from '@/domain/seedbed/recordedSeedbed';
import { usePlanningReferences } from '@/features/advice/hooks/usePlanningReferences';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { useGroundCatalogue } from '@/features/catalogue/products/hooks/useGroundCatalogue';
import type { PlanRunner } from '@/features/planning/hooks/usePlanRunner';
import type {
  PlanCards,
  PlanInputs,
  PlanProgress,
  PlanRows,
  PlanStatus,
  PlanViewState,
} from '@/features/planning/types/planDraftTypes';
import { readDraftPlan } from '@/features/planning/utils/draftPlanStorage';
import { useI18n } from '@/shared/i18n/I18nProvider';

import { useAmendmentHistory } from './useAmendmentHistory';

type PlanState = PlanInputs & PlanRows & Pick<PlanRunner, 'pending'> & PlanStatus & PlanProgress & PlanCards;

/** The plan as the planner shows it. With a focus, the rows of the other activities are hidden but still count. */
export function usePlanView(plan: PlanState): PlanViewState {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const reference = usePlanningReferences();
  const { garden, activityFocus, stagedRemovals } = plan;
  const transplantOptions = useMemo(() => transplantCandidates(garden.beds), [garden.beds]);
  const view = planView({
    source: plan.source,
    review: plan.review,
    proposals: plan.proposals,
    garden,
    seedbedChanges: plan.seedbedChanges,
    rows: plan.rows,
    removed: stagedRemovals.map(({ row }) => row),
    removedStoredKeys: plan.removedLocalBatches,
    // The rows kept in this browser give the hidden rows their details, until Part 6p reads them elsewhere.
    focus: activityFocus
      ? { defaults: plan.overviewDefaults, stored: readDraftPlan(plan.userId, plan.source) }
      : undefined,
    references: { data: reference.references, loaded: reference.loaded },
    transplantOptions,
    today: plan.today,
    language: { t, locale, display },
  });
  const amendments = view.amendmentScopes.size > 0;
  const amendmentCatalogue = useGroundCatalogue({ enabled: amendments });
  const amendmentHistory = useAmendmentHistory(garden.id, amendments);
  const hasRemovals = stagedRemovals.length > 0;
  const disabled = plan.pending || !!plan.refreshContext || plan.reviewRefreshNeeded;

  return {
    ...view,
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
