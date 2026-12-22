/*
 * The rows of a plan draft rebuilt after the draft was saved, from the review of the saved
 * version. Each new proposal keeps the row edited for it, or the details saved with the draft.
 * A row added by hand stays while its place exists and its seedbed still matches. With
 * `keepSowings` (the seedbed or a transplant changed), a sowing is matched by its crop, so
 * its row survives the seedbed's new lines and takes them. useDraftRefresh.ts reads the review and keeps the result.
 */

import { activityKey, matchesActivityScope, scopeAreas } from '@/domain/activities/activityProposals';
import type { ActivityProposal } from '@/domain/activities/activityProposals';
import {
  manualDraftActivities,
  manualSowingCrops,
  rowProposal,
  scopedRowSeedbed,
  sowingCrop,
} from '@/domain/activities/draftActivities';
import type { DraftActivity, SavedDraftActivity } from '@/domain/activities/draftActivities';
import type { DraftSource } from '@/domain/activities/drafts';
import { withDraftDetails } from '@/domain/activities/newDraftActivities';
import type { SeedbedLinkChange } from '@/domain/activities/planSeedbed';
import { areaKey } from '@/domain/layout/areaPlan';
import { cropSelectionKey } from '@/domain/layout/cropSnapshot';
import { isSeedbedActivityType } from '@/domain/seedbed/recordedSeedbed';
import type { SeedbedLink } from '@/domain/seedbed/seedbed';
import type { PendingRefresh, ReviewedDraftPlan } from '@/features/planning/types/draftPlan';

/** What the rows are rebuilt from: the plan before the save, the next review and the rows saved with the draft. */
export type RefreshInputs = {
  readonly refresh: PendingRefresh;
  /** The review context of the saved version. */
  readonly next: ReviewedDraftPlan;
  /** The proposals the plan had before the save. */
  readonly proposals: readonly ActivityProposal[];
  readonly initialRows: readonly DraftActivity[];
  readonly seedbedChanges: ReadonlyMap<string, SeedbedLinkChange>;
  readonly savedSeedbedLinks: ReadonlyMap<string, SeedbedLink>;
  readonly activityFocus: string | undefined;
  /** The rows saved with the draft, as the saved version still uses them, less those a removal took away. */
  readonly cached: readonly SavedDraftActivity[];
  readonly newRow: (
    suggestion: ActivityProposal,
    options: { automatic: boolean },
    current: ReviewedDraftPlan,
  ) => DraftActivity;
};

/** The rebuilt rows, and the baseline they are compared with when they could not be saved. */
export type RefreshedPlan = { readonly rows: DraftActivity[]; readonly baseline: DraftActivity[] };

type RefreshedSuggestion = {
  readonly baseline: DraftActivity;
  readonly previous: DraftActivity | undefined;
  readonly crop: string | undefined;
  readonly row: DraftActivity;
};

/** Rebuilds the rows of the plan from the saved version: see the top of this file. */
export function refreshedPlan(inputs: RefreshInputs): RefreshedPlan {
  const { refresh } = inputs;
  const { mergedTransplants, suggestions } = refreshedSuggestions(inputs);
  const manualRows = refreshedManualRows(inputs, mergedTransplants);
  const manualCrops = manualSowingCrops(manualRows);
  return {
    rows: [
      ...suggestions.flatMap((item) =>
        refresh.keepSowings && !item.previous && item.crop && manualCrops.has(item.crop) ? [] : [item.row],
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
  const reviewKey = (proposal: ActivityProposal) => {
    const crop = refresh.keepSowings && sowingCrop(proposal);
    return crop ? JSON.stringify(['seedbed_sowing', crop]) : activityKey(proposal);
  };
  const bySuggestion = (items: readonly DraftActivity[]) =>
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
  return (proposal: ActivityProposal) =>
    proposal.type === 'transplant' && newTransplantScopes.has(areaKey(proposal))
      ? refresh.editedRows.find(
          (row) =>
            !row.suggestion &&
            row.activityType === 'transplant' &&
            (matchesActivityScope(proposal, rowProposal(row)) ||
              JSON.stringify(row.seedbedLines) === JSON.stringify(proposal.seedbedLines)),
        )
      : undefined;
}

// The key keeps a proposal through new values, so the row takes them unless they are the same.
// A transplant keeps its own lines, which its card edits.
function updatedRow(row: DraftActivity, proposal: ActivityProposal): DraftActivity {
  return row.suggestion && proposalValues(row.suggestion) === proposalValues(proposal)
    ? row
    : { ...row, suggestion: proposal, seedbedLines: proposal.seedbedLines };
}

function proposalValues(proposal: ActivityProposal): string {
  const values = proposal.transplantCropKey ? [] : [proposal.changes, proposal.seedbedLines];
  return JSON.stringify([activityKey(proposal), ...values]);
}

// The rows added by hand that the saved version still has a place and a seedbed for.
function refreshedManualRows(
  { refresh, next, cached, activityFocus }: RefreshInputs,
  mergedTransplants: ReadonlySet<string>,
): DraftActivity[] {
  const { editedRows, keepSowings } = refresh;
  const nextSource = next.source;
  const manualInputs = new Map(
    (activityFocus ? manualDraftActivities(cached, nextSource) : []).map((row) => [row.id, row]),
  );
  for (const row of editedRows) if (!row.suggestion) manualInputs.set(row.id, row);
  return [...manualInputs.values()].flatMap((row) => {
    if (row.suggestion || mergedTransplants.has(row.id) || !placeExists(nextSource, row)) return [];
    if (!isSeedbedActivityType(row.activityType) || row.sowingBatchId) return [row];
    const seedbedLines = scopedRowSeedbed(nextSource.garden, row.activityType, row);
    if (JSON.stringify(row.seedbedLines) === JSON.stringify(seedbedLines)) return [row];
    if (keepSowings && row.activityType === 'seedbed_sowing') {
      const crops = new Set(row.seedbedLines?.map((line) => cropSelectionKey(line.crop)));
      const lines = seedbedLines.filter((line) => crops.has(cropSelectionKey(line.crop)));
      if (lines.length) return [{ ...row, seedbedLines: lines }];
    }
    return [];
  });
}

// A row of an area needs the area in the saved version; a row of a bed or of the seedbed always has its place.
function placeExists(source: DraftSource, { bedId, areaId }: DraftActivity): boolean {
  if (!areaId) return true;
  return source.garden.beds.some((bed) => bed.id === bedId && scopeAreas(bed).includes(areaId));
}
