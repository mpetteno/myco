/*
 * The rows of a plan draft rebuilt after the draft was saved, from the review of the saved
 * version. Each new proposal keeps the row edited for it, or the details saved with the draft.
 * A row added by hand stays while its place exists and its seedbed still matches. With
 * `keepSowings` (the seedbed or a transplant changed), a sowing is matched by its crop, so
 * its row survives the seedbed's new lines and takes them. useDraftRefresh.ts reads the review and keeps the result.
 */

import { activityKey, matchesActivityScope, scopeAreas } from '@/domain/activities/draftActivityPlan';
import type { Suggestion } from '@/domain/activities/draftActivityPlan';
import type { DraftSource } from '@/domain/activities/gardenTimeline';
import { manualDraftRows, rowActivity, scopedRowSeedbed, sowingCrop } from '@/domain/activities/plannerRows';
import type { PlannerRow, SavedPlanRow } from '@/domain/activities/plannerRows';
import type { SeedbedChange } from '@/domain/activities/plannerSeedbed';
import { withDraftDetails } from '@/domain/activities/planRowFactory';
import { areaKey } from '@/domain/layout/areaPlan';
import { plantSelectionKey } from '@/domain/layout/plantingPlan';
import { isSeedbedPlanType } from '@/domain/seedbed/recordedSeedbed';
import type { SeedbedLink } from '@/domain/seedbed/seedbed';
import type { RefreshContext, ReviewContext } from '@/features/planning/types/planDraftTypes';

/** What the rows are rebuilt from: the plan before the save, the next review and the rows saved with the draft. */
export type RefreshInputs = {
  readonly refresh: RefreshContext;
  /** The review context of the saved version. */
  readonly next: ReviewContext;
  /** The proposals the plan had before the save. */
  readonly proposals: readonly Suggestion[];
  readonly initialRows: readonly PlannerRow[];
  readonly seedbedChanges: ReadonlyMap<string, SeedbedChange>;
  readonly savedSeedbedLinks: ReadonlyMap<string, SeedbedLink>;
  readonly activityFocus: string | undefined;
  /** The rows saved with the draft, as the saved version still uses them, less those a removal took away. */
  readonly cached: readonly SavedPlanRow[];
  readonly newRow: (suggestion: Suggestion, options: { automatic: boolean }, current: ReviewContext) => PlannerRow;
};

/** The rebuilt rows, and the baseline they are compared with when they could not be saved. */
export type RefreshedPlan = { readonly rows: PlannerRow[]; readonly baseline: PlannerRow[] };

type RefreshedSuggestion = {
  readonly baseline: PlannerRow;
  readonly previous: PlannerRow | undefined;
  readonly crop: string | undefined;
  readonly row: PlannerRow;
};

/** Rebuilds the rows of the plan from the saved version: see the top of this file. */
export function refreshedPlan(inputs: RefreshInputs): RefreshedPlan {
  const { refresh } = inputs;
  const { mergedTransplants, suggestions } = refreshedSuggestions(inputs);
  const manualRows = refreshedManualRows(inputs, mergedTransplants);
  const manualSowingCrops = new Set(
    manualRows
      .filter((row) => row.activityType === 'seedbed_sowing')
      .flatMap((row) => (row.seedbedPlan ?? []).map((line) => plantSelectionKey(line.crop))),
  );
  return {
    rows: [
      ...suggestions.flatMap((item) =>
        refresh.keepSowings && !item.previous && item.crop && manualSowingCrops.has(item.crop) ? [] : [item.row],
      ),
      ...manualRows,
    ],
    baseline: suggestions.map((item) => item.baseline),
  };
}

// Each proposal of the saved version, with the row the plan had for it, the transplant added by
// hand that it now covers, or the details kept for it.
function refreshedSuggestions(inputs: RefreshInputs) {
  const { refresh, next, proposals, initialRows, cached, newRow } = inputs;
  const reviewKey = (proposal: Suggestion) => {
    const crop = refresh.keepSowings && sowingCrop(proposal);
    return crop ? JSON.stringify(['seedbed_sowing', crop]) : activityKey(proposal);
  };
  const bySuggestion = (items: readonly PlannerRow[]) =>
    new Map(items.flatMap((row) => (row.suggestion ? [[reviewKey(row.suggestion), row] as const] : [])));
  const previousRows = bySuggestion(refresh.editedRows);
  const previousDefaults = bySuggestion(initialRows);
  const cachedByKey = new Map(cached.map((row) => [row.activityKey, row]));
  const cachedProposals = new Map(
    proposals.flatMap((proposal) => {
      const entry = cachedByKey.get(activityKey(proposal));
      return entry ? [[reviewKey(proposal), entry] as const] : [];
    }),
  );
  const coveredTransplant = manualTransplantCover(inputs);
  const mergedTransplants = new Set<string>();
  const suggestions = next.proposals.map((proposal): RefreshedSuggestion => {
    const previousDefault = previousDefaults.get(reviewKey(proposal));
    const manualTransplant = coveredTransplant(proposal);
    if (manualTransplant) mergedTransplants.add(manualTransplant.id);
    const previous = previousRows.get(reviewKey(proposal)) ?? manualTransplant;
    const stored = cachedProposals.get(reviewKey(proposal));
    const baseline = previousDefault
      ? updatedRow(previousDefault, proposal)
      : newRow(proposal, { automatic: true }, next);
    // A row the draft already had is updated; a new one takes its cached details, if any.
    const cachedRow = !previous && stored ? withDraftDetails(baseline, stored) : baseline;
    return {
      baseline,
      previous,
      crop: sowingCrop(proposal),
      row: previous ? updatedRow(previous, proposal) : cachedRow,
    };
  });
  return { mergedTransplants, suggestions };
}

// The transplant added by hand that a new transplant proposal covers: one whose seedbed link
// the plan added and the save turned into a proposal.
function manualTransplantCover({ refresh, seedbedChanges, savedSeedbedLinks }: RefreshInputs) {
  const newTransplantScopes = new Set(
    [...seedbedChanges].flatMap(([key, { link }]) => (savedSeedbedLinks.has(key) ? [] : [areaKey(link)])),
  );
  return (proposal: Suggestion) =>
    proposal.type === 'transplant' && newTransplantScopes.has(areaKey(proposal))
      ? refresh.editedRows.find(
          (row) =>
            !row.suggestion &&
            row.activityType === 'transplant' &&
            (matchesActivityScope(proposal, rowActivity(row)) ||
              JSON.stringify(row.seedbedPlan) === JSON.stringify(proposal.seedbedPlan)),
        )
      : undefined;
}

// The key keeps a proposal through new values, so the row takes them unless they are the same.
// A transplant keeps its own lines, which its card edits.
function updatedRow(row: PlannerRow, proposal: Suggestion): PlannerRow {
  return row.suggestion && proposalValues(row.suggestion) === proposalValues(proposal)
    ? row
    : { ...row, suggestion: proposal, seedbedPlan: proposal.seedbedPlan };
}

function proposalValues(proposal: Suggestion): string {
  const values = proposal.transplantCropKey ? [] : [proposal.changes, proposal.seedbedPlan];
  return JSON.stringify([activityKey(proposal), ...values]);
}

// The rows added by hand that the saved version still has a place and a seedbed for.
function refreshedManualRows(
  { refresh, next, cached, activityFocus }: RefreshInputs,
  mergedTransplants: ReadonlySet<string>,
): PlannerRow[] {
  const { editedRows, keepSowings } = refresh;
  const nextSource = next.source;
  const manualInputs = new Map((activityFocus ? manualDraftRows(cached, nextSource) : []).map((row) => [row.id, row]));
  for (const row of editedRows) if (!row.suggestion) manualInputs.set(row.id, row);
  return [...manualInputs.values()].flatMap((row) => {
    if (row.suggestion || mergedTransplants.has(row.id) || !placeExists(nextSource, row)) return [];
    if (!isSeedbedPlanType(row.activityType) || row.sowingBatchId) return [row];
    const seedbedPlan = scopedRowSeedbed(nextSource.garden, row.activityType, row);
    if (JSON.stringify(row.seedbedPlan) === JSON.stringify(seedbedPlan)) return [row];
    if (keepSowings && row.activityType === 'seedbed_sowing') {
      const crops = new Set(row.seedbedPlan?.map((line) => plantSelectionKey(line.crop)));
      const lines = seedbedPlan.filter((line) => crops.has(plantSelectionKey(line.crop)));
      if (lines.length) return [{ ...row, seedbedPlan: lines }];
    }
    return [];
  });
}

// A row of an area needs the area in the saved version; a row of a bed or of the seedbed always has its place.
function placeExists(source: DraftSource, { bedId, areaId }: PlannerRow): boolean {
  if (!areaId) return true;
  return source.garden.beds.some((bed) => bed.id === bedId && scopeAreas(bed).includes(areaId));
}
