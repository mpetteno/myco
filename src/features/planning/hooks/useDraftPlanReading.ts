/*
 * What a plan draft opens with: the review of the draft and the plan's rows saved with it, read
 * together, so that the two belong to the same moment. A failure of either is one failure, and
 * one retry reads both again; a reload reads them for the draft as the open plan shows it now,
 * which a save of the draft in the plan moves on, to open the plan anew.
 */

import { useEffect, useState } from 'react';

import type { ActivityReview } from '@/domain/activities/activityProposals';
import type { DraftSource } from '@/domain/activities/drafts';
import { reviewDraftActivities } from '@/features/records/api/activityRepository';
import { loadDraftActivities } from '@/features/records/api/draftRepository';
import type { SavedDraftActivities } from '@/features/records/api/draftRepository';
import type { DataError } from '@/shared/errors/dataError';
import { errorText, toDataError } from '@/shared/errors/dataError';
import { useI18n } from '@/shared/i18n/I18nProvider';

/** The review and the saved rows once both are read, or why they could not be. */
export type DraftPlanReading = {
  /** What was read, with the draft it was read for. */
  readonly opened:
    | { readonly source: DraftSource; readonly review: ActivityReview; readonly stored: SavedDraftActivities }
    | undefined;
  readonly error: string;
  /** Reads both again for the same draft, after a failure. */
  readonly readAgain: () => void;
  /** Reads both for `source`, the draft the open plan shows now, to open the plan anew. */
  readonly readAt: (source: DraftSource) => void;
};

const noRows: SavedDraftActivities = { version: undefined, rows: [] };

/** Reads what the plan of `source` opens with, once; the source is the one the plan opened for, until a reload names another. */
export function useDraftPlanReading(source: DraftSource): DraftPlanReading {
  const { t } = useI18n();
  const [reading, setReading] = useState({ source, attempt: 0 });
  const [opened, setOpened] = useState<DraftPlanReading['opened']>();
  // The failure is kept, and worded while rendering, so a language switch reads nothing again.
  const [failure, setFailure] = useState<DataError>();
  useEffect(() => {
    if (opened) return;
    let active = true;
    const at = reading.source;
    void Promise.all([
      reviewDraftActivities(at),
      at.draftId ? loadDraftActivities(at.draftId) : Promise.resolve(noRows),
    ]).then(
      ([review, stored]) => {
        if (active) setOpened({ source: at, review, stored });
      },
      (problem) => {
        if (active) setFailure(toDataError(problem));
      },
    );
    return () => {
      active = false;
    };
  }, [reading, opened]);

  function readAt(next: DraftSource) {
    setOpened(undefined);
    setFailure(undefined);
    setReading((current) => ({ source: next, attempt: current.attempt + 1 }));
  }

  return { opened, error: failure ? errorText(failure, t) : '', readAgain: () => readAt(reading.source), readAt };
}
