/*
 * What a plan draft opens with: the review of the draft and the plan's rows saved with it, read
 * together, so that the two belong to the same moment. A failure of either is one failure, and
 * one retry reads both again. A retry, and the reload of an open plan that is out of date, first
 * read the draft itself, which another tab or member may have saved since; the workspace is told
 * when it moved on. A reload that fails leaves the open plan as it is; an answer that comes
 * after the page was left changes nothing, as another draft may be open by then.
 */

import { useEffect, useRef, useState } from 'react';

import type { ActivityReview } from '@/domain/activities/activityProposals';
import { savedDraftSource } from '@/domain/activities/drafts';
import type { DraftSource, GardenDraft } from '@/domain/activities/drafts';
import type { ReloadPlan } from '@/features/planning/types/draftPlan';
import type { TypedPlan } from '@/features/planning/utils/keptEdits';
import { reviewDraftActivities } from '@/features/records/api/activityRepository';
import { loadDraft, loadDraftActivities } from '@/features/records/api/draftRepository';
import type { SavedDraftActivities } from '@/features/records/api/draftRepository';
import type { DataError } from '@/shared/errors/dataError';
import { errorText, toDataError } from '@/shared/errors/dataError';
import { useI18n } from '@/shared/i18n/I18nProvider';

type PlanRead = {
  readonly source: DraftSource;
  readonly review: ActivityReview;
  readonly stored: SavedDraftActivities;
};

/** The review and the saved rows once both are read, or why they could not be. */
export type DraftPlanReading = {
  /**
   * What was read, with the draft it was read for, what a reload kept of the plan before, and how
   * many reloads came before it.
   */
  readonly opened: (PlanRead & { readonly typed?: TypedPlan; readonly reloads: number }) | undefined;
  readonly error: string;
  /** Reads the draft, its review and its rows again, after a failure. */
  readonly readAgain: () => void;
  /** Reads them for the open plan, and opens it anew. */
  readonly reload: ReloadPlan;
};

const noRows: SavedDraftActivities = { version: undefined, rows: [] };

/** Reads what the plan of `source` opens with, once, and again when asked. `onDraftChanged` hears of a draft saved elsewhere since. */
export function useDraftPlanReading(
  source: DraftSource,
  onDraftChanged: (draft: GardenDraft) => void,
): DraftPlanReading {
  const { t } = useI18n();
  const [openedFor] = useState(source);
  const [opened, setOpened] = useState<DraftPlanReading['opened']>();
  // The failure is kept, and worded while rendering, so a language switch reads nothing again.
  const [failure, setFailure] = useState<DataError>();
  const mounted = useRef(true);
  useEffect(() => {
    let active = true;
    mounted.current = true;
    void readPlan(openedFor).then(
      (read) => {
        if (active) setOpened({ ...read, reloads: 0 });
      },
      (problem) => {
        if (active) setFailure(toDataError(problem));
      },
    );
    return () => {
      active = false;
      mounted.current = false;
    };
  }, [openedFor]);

  async function readNewest(shown: DraftSource, typed?: TypedPlan) {
    const draft = shown.draftId ? await loadDraft(shown.draftId) : undefined;
    const read = await readPlan(draft ? savedDraftSource(draft, shown.garden) : shown);
    if (!mounted.current) return;
    if (draft && draft.version !== shown.version) onDraftChanged(draft);
    setOpened((current) => ({ ...read, typed, reloads: (current?.reloads ?? 0) + 1 }));
  }

  function readAgain() {
    setFailure(undefined);
    readNewest(openedFor).catch((problem: unknown) => setFailure(toDataError(problem)));
  }

  return { opened, error: failure ? errorText(failure, t) : '', readAgain, reload: readNewest };
}

async function readPlan(source: DraftSource): Promise<PlanRead> {
  const [review, stored] = await Promise.all([
    reviewDraftActivities(source),
    source.draftId ? loadDraftActivities(source.draftId) : noRows,
  ]);
  return { source, review, stored };
}
