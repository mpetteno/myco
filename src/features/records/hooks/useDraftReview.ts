/*
 * A draft's review, as the advice panel's upcoming work shows it: read through the review's
 * query, again when the day or the history it was read after changes. See docs/architecture.md,
 * "Loaded data".
 */

import { useQuery } from '@tanstack/react-query';

import type { ActivityReview } from '@/domain/activities/draftActivityPlan';
import type { DraftSource } from '@/domain/activities/gardenTimeline';
import { draftReviewQuery } from '@/features/records/api/queries';

/** The review once read; whether a read is on its way, a first one or one asked again after a failure. */
export type DraftReview = {
  readonly review: ActivityReview | undefined;
  readonly reading: boolean;
  readonly retry: () => void;
};

/** The review of `source` on `today`, read after the history `revision` names; none without a source. */
export function useDraftReview(source: DraftSource | undefined, today: string, revision: string): DraftReview {
  const read = useQuery(draftReviewQuery(source, today, revision));
  return {
    review: source ? read.data : undefined,
    reading: !!source && (read.isPending || (read.isError && read.isFetching)),
    retry: () => void read.refetch(),
  };
}
