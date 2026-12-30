/*
 * The calendar area's queries: the feed of one garden and the care it puts aside, kept under the
 * garden's key so a garden opened again drops them with the rest. See docs/architecture.md,
 * "Loaded data".
 */

import type { CareMark } from '@/domain/calendar/careMarks';
import type { FeedSubscription } from '@/features/calendar/types/calendarFeed';
import type { Query } from '@/shared/types/query';

import { loadFeed } from './calendarSyncRepository';
import { loadCareMarks } from './careMarkRepository';

/** The key of a garden's calendar feed. */
export const calendarFeedKey = (gardenId: string) => ['garden', gardenId, 'calendarFeed'] as const;

/** A garden's calendar feed; null when it has none. */
export const calendarFeedQuery = (gardenId: string): Query<FeedSubscription | null> => ({
  queryKey: calendarFeedKey(gardenId),
  queryFn: () => loadFeed(gardenId),
});

/** The key of the care a garden puts aside. */
export const careMarksKey = (gardenId: string) => ['garden', gardenId, 'careMarks'] as const;

/** The care a garden puts aside: what it skipped and what it does not follow. */
export const careMarksQuery = (gardenId: string): Query<CareMark[]> => ({
  queryKey: careMarksKey(gardenId),
  queryFn: () => loadCareMarks([gardenId]),
});
