/*
 * The calendar area's queries: the feed of one garden, kept under the garden's key so a garden
 * opened again drops it with the rest. See docs/architecture.md, "Loaded data".
 */

import type { FeedSubscription } from '@/features/calendar/types/calendarFeed';
import type { Query } from '@/shared/types/query';

import { subscriptionRequest } from './calendarSyncRepository';

/** The key of a garden's calendar feed. */
export const calendarFeedKey = (gardenId: string) => ['garden', gardenId, 'calendarFeed'] as const;

/** A garden's calendar feed; null when it has none. */
export const calendarFeedQuery = (gardenId: string): Query<FeedSubscription | null> => ({
  queryKey: calendarFeedKey(gardenId),
  queryFn: () => subscriptionRequest(gardenId, 'load'),
});
