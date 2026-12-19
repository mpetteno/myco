/*
 * The rows of a plan draft and what they are planned from: the reviewed draft, the seedbed
 * changes made in the planner, and the rows as last saved. A plan opens with one row per
 * suggestion of the review, the details kept in this browser (draftPlanStorage.ts) and the
 * rows added by hand.
 */

import { useMemo, useState } from 'react';

import { activitySuggestions } from '@/domain/activities/activitySuggestions';
import { activityKey } from '@/domain/activities/draftActivityPlan';
import type { Suggestion } from '@/domain/activities/draftActivityPlan';
import type { DraftSource } from '@/domain/activities/gardenTimeline';
import {
  draftRowKey,
  editableSavedRows,
  manualDraftRows,
  savedRow,
  sowingCrop,
  storedProposal,
  isPositionSuggestion,
} from '@/domain/activities/plannerRows';
import type { PlannerRow, SavedPlanRow } from '@/domain/activities/plannerRows';
import { gardenWithSeedbedChanges } from '@/domain/activities/plannerSeedbed';
import type { SeedbedChange } from '@/domain/activities/plannerSeedbed';
import { newPlannerRow, rowWork, withDraftDetails } from '@/domain/activities/planRowFactory';
import type { PlanContext } from '@/domain/activities/planRowFactory';
import { MAX_TITLE_LENGTH } from '@/domain/fieldLimits';
import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import { plantSelectionKey } from '@/domain/layout/plantingPlan';
import { seedbedLinkKey } from '@/domain/seedbed/seedbed';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import type {
  PlanInputs,
  PlanRows,
  ReviewContext,
  ReviewScheduleProps,
} from '@/features/planning/types/planDraftTypes';
import { readDraftPlan, writeDraftPlan } from '@/features/planning/utils/draftPlanStorage';
import { dataError } from '@/shared/errors/dataError';
import { useI18n } from '@/shared/i18n/I18nProvider';

type Opening = {
  cached: readonly SavedPlanRow[];
  source: DraftSource;
  garden: SavedGarden;
  focusedProposals: readonly Suggestion[];
  activityFocus: string | undefined;
  newRow: PlanRows['newRow'];
} & Pick<ReviewScheduleProps, 'bedId' | 'manualTitle' | 'manualDate'>;

type Opened = Pick<ReviewScheduleProps, 'source' | 'review' | 'bedId' | 'manualTitle' | 'manualDate'> &
  Pick<PlanInputs, 'userId'> & {
    initialFocus?: string;
  };

/** The rows of the plan and the draft they belong to. */
export function usePlanRows({
  source: initialSource,
  review: initialReview,
  initialFocus,
  ...opened
}: Opened): PlanRows {
  // The React Compiler cannot compile this: it uses a function above its declaration.
  'use no memo';
  const { userId, bedId, manualTitle, manualDate } = opened;
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const [context, setContext] = useState<ReviewContext>(() => ({
    source: initialSource,
    review: initialReview,
    proposals: activitySuggestions(initialSource.garden, initialReview),
  }));
  const { source, review, proposals } = context;
  const [seedbedChanges, setSeedbedChanges] = useState<ReadonlyMap<string, SeedbedChange>>(new Map());
  const [activityFocus, setActivityFocus] = useState(initialFocus);
  const focusedProposals = activityFocus ? proposals.filter((row) => activityKey(row) === activityFocus) : proposals;
  const [initialRows, setInitialRows] = useState(() => {
    const cached = editableSavedRows(readDraftPlan(userId, source), review);
    return openingRows({
      cached,
      source,
      // No seedbed change exists yet, so the garden is the saved one.
      garden: source.garden,
      focusedProposals,
      activityFocus,
      newRow,
      bedId,
      manualTitle,
      manualDate,
    });
  });
  const [rows, setRows] = useState(initialRows);
  const [overviewDefaults, setOverviewDefaults] = useState(
    () =>
      new Map(
        activityFocus
          ? proposals.map((proposal) => [activityKey(proposal), newRow(proposal, { automatic: true })])
          : [],
      ),
  );
  const savedSeedbedLinks = useMemo(
    () => new Map(source.garden.seedbed?.links.map((link) => [seedbedLinkKey(link), link])),
    [source.garden.seedbed],
  );
  const garden = useMemo(
    () => gardenWithSeedbedChanges(source.garden, savedSeedbedLinks, seedbedChanges),
    [source.garden, savedSeedbedLinks, seedbedChanges],
  );

  function workFor(suggestion: Suggestion, current: PlanContext = context) {
    return rowWork(suggestion, current, { t, locale, display });
  }
  function newRow(suggestion: Suggestion, options: { automatic: boolean }, current: PlanContext = context) {
    return newPlannerRow(suggestion, options, current, { t, locale, display });
  }

  function missingPositionRows(current: readonly PlannerRow[], next: ReviewContext) {
    const active = new Set(current.flatMap((row) => (row.suggestion ? [activityKey(row.suggestion)] : [])));
    return next.proposals
      .filter(
        (proposal) =>
          isPositionSuggestion(proposal) &&
          !active.has(activityKey(proposal)) &&
          (!activityFocus || activityFocus === activityKey(proposal)),
      )
      .map((proposal) => newRow(proposal, { automatic: true }, next));
  }

  function persistPlan(
    nextSource: DraftSource,
    nextRows: readonly PlannerRow[],
    focus?: string,
    removedKeys?: ReadonlySet<string>,
  ) {
    const entries = nextRows.map(savedRow);
    const replaced = new Set(entries.map(draftRowKey));
    const otherRows = focus
      ? readDraftPlan(userId, nextSource).filter(
          (row) => row.activityKey !== focus && !replaced.has(draftRowKey(row)) && !removedKeys?.has(draftRowKey(row)),
        )
      : [];
    try {
      writeDraftPlan(userId, nextSource, [...otherRows, ...entries]);
    } catch {
      throw dataError('timeline.draftPlanStorageFailed');
    }
  }

  return {
    context,
    setContext,
    source,
    review,
    proposals,
    seedbedChanges,
    setSeedbedChanges,
    savedSeedbedLinks,
    garden,
    seedbedEdited: garden !== source.garden,
    activityFocus,
    setActivityFocus,
    focusedProposals,
    initialRows,
    setInitialRows,
    rows,
    setRows,
    overviewDefaults,
    setOverviewDefaults,
    workFor,
    newRow,
    missingPositionRows,
    persistPlan,
  };
}

function openingRows({ cached, source, garden, focusedProposals, activityFocus, newRow, ...added }: Opening) {
  const { bedId, manualTitle, manualDate } = added;
  const manual = activityFocus ? [] : manualDraftRows(cached, source);
  const manualCrops = new Set(
    manual
      .filter((row) => row.activityType === 'seedbed_sowing')
      .flatMap((row) => (row.seedbedPlan ?? []).map((line) => plantSelectionKey(line.crop))),
  );
  const plannedCrops = new Set(
    garden.seedbed?.links.filter((link) => link.sowingManagedInPlanner).map((link) => link.cropKey),
  );
  const generated = focusedProposals.flatMap((proposal) => {
    const crop = sowingCrop(proposal);
    if (crop && manualCrops.has(crop) && plannedCrops.has(crop)) return [];
    const row = newRow(proposal, { automatic: true });
    const previous = storedProposal(cached, proposal);
    return [
      previous
        ? withDraftDetails(
            row,
            previous.activityKey === activityKey(proposal) ? previous : { ...previous, title: row.title },
          )
        : row,
    ];
  });
  generated.push(...manual);
  if (!manualTitle && !manualDate) return generated;
  const activity = newRow({ type: 'other', bedId }, { automatic: false });
  return [
    ...generated,
    { ...activity, title: manualTitle?.slice(0, MAX_TITLE_LENGTH) ?? activity.title, plannedDate: manualDate ?? '' },
  ];
}
