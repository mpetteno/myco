/*
 * The plan of a draft as one model (types/planModel.ts) held in a reducer
 * (utils/planReducer.ts), with what it is planned from: the reviewed draft, the seedbed changes
 * made in the planner, and the rows as last saved. A plan opens with one row per suggestion of
 * the review, the details saved with the draft for it and the rows added by hand; a save of the
 * rows sends the whole list at the version it was read at.
 */

import { useMemo, useReducer } from 'react';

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
import { newPlannerRow, rowWork, withDraftDetails } from '@/domain/activities/planRowFactory';
import type { PlanContext, PlanLanguage } from '@/domain/activities/planRowFactory';
import { MAX_TITLE_LENGTH } from '@/domain/fieldLimits';
import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import { plantSelectionKey } from '@/domain/layout/plantingPlan';
import { seedbedLinkKey } from '@/domain/seedbed/seedbed';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import type { PlanRunner } from '@/features/planning/hooks/usePlanRunner';
import type { PlanModelState, ReviewContext, PlanGiven } from '@/features/planning/types/planDraftTypes';
import type { PlanOpening } from '@/features/planning/types/planModel';
import { openedPlan, planReducer } from '@/features/planning/utils/planReducer';
import { loadDraftActivities, saveDraftActivities } from '@/features/records/api/draftRepository';
import { dataError, toDataError } from '@/shared/errors/dataError';
import { useI18n } from '@/shared/i18n/I18nProvider';

type Opening = {
  cached: readonly SavedPlanRow[];
  source: DraftSource;
  garden: SavedGarden;
  focusedProposals: readonly Suggestion[];
  activityFocus: string | undefined;
  newRow: (suggestion: Suggestion, options: { automatic: boolean }) => PlannerRow;
} & Pick<PlanGiven, 'bedId' | 'manualTitle' | 'manualDate'>;

type Opened = Pick<PlanGiven, 'source' | 'review' | 'stored' | 'bedId' | 'manualTitle' | 'manualDate'> &
  Pick<PlanRunner, 'request'> & {
    initialFocus?: string;
  };

/** The plan and the draft it belongs to. */
export function usePlanModel({ initialFocus, request, ...opened }: Opened): PlanModelState {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const language = { t, locale, display };
  const [model, edit] = useReducer(planReducer, undefined, () =>
    openedPlan(openingPlan({ ...opened, initialFocus }, language)),
  );
  const { context, seedbedChanges, activityFocus } = model;
  const { source, review, proposals } = context;
  const focusedProposals = activityFocus ? proposals.filter((row) => activityKey(row) === activityFocus) : proposals;
  const savedSeedbedLinks = useMemo(
    () => new Map(source.garden.seedbed?.links.map((link) => [seedbedLinkKey(link), link])),
    [source.garden.seedbed],
  );
  const garden = useMemo(
    () => gardenWithSeedbedChanges(source.garden, savedSeedbedLinks, seedbedChanges),
    [source.garden, savedSeedbedLinks, seedbedChanges],
  );

  function workFor(suggestion: Suggestion, current: PlanContext = context) {
    return rowWork(suggestion, current, language);
  }

  function newRow(suggestion: Suggestion, options: { automatic: boolean }, current: PlanContext = context) {
    return newPlannerRow(suggestion, options, current, language);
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

  // The list and the draft refuse with the same conflict. Only a list another tab or member saved
  // since it was read says so, to reload the plan; a draft saved elsewhere reads as any conflict.
  async function storeRows(nextSource: DraftSource, rows: readonly SavedPlanRow[]) {
    const { draftId } = nextSource;
    if (!draftId) return;
    const draft = { gardenId: nextSource.garden.id, id: draftId, version: nextSource.version };
    const key = JSON.stringify(['save-plan-rows', draftId, nextSource.version, model.stored.version, rows]);
    try {
      const stored = await request(key, (id) => saveDraftActivities(draft, model.stored.version, rows, id));
      edit({ type: 'rowsStored', stored });
    } catch (problem) {
      if (toDataError(problem).kind === 'conflict' && (await listChanged(draftId)))
        throw dataError('timeline.planRowsChanged', { kind: 'conflict' });
      throw problem;
    }
  }

  async function listChanged(draftId: string) {
    const current = await loadDraftActivities(draftId).catch(() => undefined);
    return current !== undefined && current.version !== model.stored.version;
  }

  async function persistPlan(
    nextSource: DraftSource,
    nextRows: readonly PlannerRow[],
    focus?: string,
    removedKeys?: ReadonlySet<string>,
  ) {
    const entries = nextRows.map(savedRow);
    const replaced = new Set(entries.map(draftRowKey));
    const otherRows = focus
      ? model.stored.rows.filter(
          (row) => row.activityKey !== focus && !replaced.has(draftRowKey(row)) && !removedKeys?.has(draftRowKey(row)),
        )
      : [];
    await storeRows(nextSource, [...otherRows, ...entries]);
  }

  return {
    ...model,
    source,
    review,
    proposals,
    savedSeedbedLinks,
    garden,
    seedbedEdited: garden !== source.garden,
    focusedProposals,
    edit,
    workFor,
    newRow,
    missingPositionRows,
    persistPlan,
    storeRows,
  };
}

// The plan as it opens: the review's proposals, the rows kept for them, and with a focus the
// generated row of every activity, which the hidden rows start from.
function openingPlan(
  { source, review, stored, initialFocus, ...added }: Omit<Opened, 'request'>,
  language: PlanLanguage,
): PlanOpening {
  const context = { source, review, proposals: activitySuggestions(source.garden, review) };
  const newRow = (suggestion: Suggestion, options: { automatic: boolean }) =>
    newPlannerRow(suggestion, options, context, language);
  const focusedProposals = initialFocus
    ? context.proposals.filter((row) => activityKey(row) === initialFocus)
    : context.proposals;
  const initialRows = openingRows({
    cached: editableSavedRows(stored.rows, review),
    source,
    // No seedbed change exists yet, so the garden is the saved one.
    garden: source.garden,
    focusedProposals,
    activityFocus: initialFocus,
    newRow,
    ...added,
  });
  const overviewDefaults = new Map(
    initialFocus
      ? context.proposals.map((proposal) => [activityKey(proposal), newRow(proposal, { automatic: true })] as const)
      : [],
  );
  return { context, activityFocus: initialFocus, initialRows, overviewDefaults, stored };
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
