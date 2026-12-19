/*
 * What a plan draft opens with: the review of the draft and the plan's rows saved with it, read
 * together, so that the two belong to the same moment. A failure of either is one failure, and
 * one retry reads both again; a reload does the same for a plan that is open, to open it anew.
 */

import { useEffect, useRef, useState } from 'react';

import type { ActivityReview } from '@/domain/activities/draftActivityPlan';
import type { DraftSource } from '@/domain/activities/gardenTimeline';
import { reviewDraftActivities } from '@/features/records/api/activityRepository';
import { loadDraftActivities } from '@/features/records/api/draftRepository';
import type { DraftActivities } from '@/features/records/api/draftRepository';
import { errorText, toDataError } from '@/shared/errors/dataError';
import { useI18n } from '@/shared/i18n/I18nProvider';

/** The review and the saved rows once both are read, or why they could not be. */
export type DraftPlanReading = {
  readonly opened: { readonly review: ActivityReview; readonly stored: DraftActivities } | undefined;
  readonly error: string;
  /** Reads both again: after a failure, or to open the plan anew. */
  readonly readAgain: () => void;
};

const noRows: DraftActivities = { version: undefined, rows: [] };

/** Reads what the plan of `source` opens with, once; the source is the one the plan opened for. */
export function useDraftPlanReading(source: DraftSource): DraftPlanReading {
  const { t } = useI18n();
  const [attempt, setAttempt] = useState(0);
  const [opened, setOpened] = useState<DraftPlanReading['opened']>();
  const [error, setError] = useState('');
  const openedFor = useRef(source);
  useEffect(() => {
    if (opened) return;
    let active = true;
    const { draftId } = openedFor.current;
    void Promise.all([
      reviewDraftActivities(openedFor.current),
      draftId ? loadDraftActivities(draftId) : Promise.resolve(noRows),
    ]).then(
      ([review, stored]) => {
        if (active) setOpened({ review, stored });
      },
      (problem) => {
        if (active) setError(errorText(toDataError(problem), t));
      },
    );
    return () => {
      active = false;
    };
  }, [attempt, t, opened]);
  return {
    opened,
    error,
    readAgain: () => {
      setOpened(undefined);
      setError('');
      setAttempt((value) => value + 1);
    },
  };
}
