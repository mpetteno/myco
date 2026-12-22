/*
 * A garden's calendar feed as the app holds it: the filters it syncs, the subscription the
 * calendar-sync Edge Function answers, and what a request asks for. See docs/activities.md,
 * "Calendar sync".
 */

import type { ActivityType } from '@/domain/activities/activities';
import type { CalendarStatus } from '@/domain/calendar/calendarEntries';

/** The work a feed syncs: the entries of these statuses and types. */
export type FeedFilters = { statuses: readonly CalendarStatus[]; activityTypes: readonly ActivityType[] };

/** The owner's feed: its filters, the id a change names, and the signed token of its address. */
export type FeedSubscription = FeedFilters & { feedId: string; token: string };

/** What a request asks the function for: the feed, or one of the three changes. */
export type FeedAction = 'load' | 'save' | 'reset' | 'disable';

/** A change to the feed. */
export type FeedChange = Exclude<FeedAction, 'load'>;
