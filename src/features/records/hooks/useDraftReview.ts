/*
 * A draft's review, as the advice panel's upcoming work shows it: read through the review's
 * query while the screen is shown, again when the day or the history it was read after changes.
 * A read the store makes on its own keeps the review shown, and fails quietly. See
 * docs/architecture.md, "Loaded data".
 */

import { useQuery } from '@tanstack/react-query';
import { useContext } from 'react';

import type { ActivityReview } from '@/domain/activities/draftActivityPlan';
import type { DraftSource } from '@/domain/activities/gardenTimeline';
import { draftReviewQuery } from '@/features/records/api/queries';
import { ScreenShownScope } from '@/shared/navigation/ScreenShownScope';

/** The review once read; whether a read is on its way with no review to show, a first one or one asked again after a failure. */
export type DraftReview = {
  readonly review: ActivityReview | undefined;
  readonly reading: boolean;
  readonly retry: () => void;
};

/** The review of `source` on `today`, read after the history `revision` names; none without a source. */
export function useDraftReview(source: DraftSource | undefined, today: string, revision: string): DraftReview {
  const shown = useContext(ScreenShownScope);
  const read = useQuery({ ...draftReviewQuery(source, today, revision), enabled: shown });
  const nothingShown = read.data === undefined;
  return {
    review: source ? read.data : undefined,
    reading: !!source && nothingShown && (read.isPending || read.isFetching),
    retry: () => void read.refetch(),
  };
}
