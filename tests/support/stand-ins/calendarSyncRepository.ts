/*
 * The stand-in for calendarSyncRepository in the UI tests: the garden's feed is the fixture's
 * `calendarSubscription`, each request is logged in `calendarSyncRequests`, and
 * `calendarSyncGate` can hold or fail it, failing in the feed's words. A change answers a new feed as the function does: a
 * save keeps the feed id and takes the filters, a reset gives a new feed id and token, a disable none.
 */

import { calendarSyncTexts } from '@/features/calendar/api/calendarSyncErrors';
import type * as Real from '@/features/calendar/api/calendarSyncRepository';
import type { FeedFilters, FeedSubscription } from '@/features/calendar/types/calendarFeed';

import { wordedBy } from './failures';
import { clone, fixture, logTo, passGate, standsInFor } from './fixture';

export const loadFeed: typeof Real.loadFeed = (gardenId) => answered({ gardenId, action: 'load' });

export const saveFeed: typeof Real.saveFeed = (gardenId, expectedFeedId, filters) =>
  answered({ gardenId, action: 'save', expectedFeedId, ...filters });

export const resetFeed: typeof Real.resetFeed = (gardenId, expectedFeedId) =>
  answered({ gardenId, action: 'reset', expectedFeedId });

export const disableFeed: typeof Real.disableFeed = (gardenId, expectedFeedId) =>
  answered({ gardenId, action: 'disable', expectedFeedId });

type FeedRequest = { gardenId: string; action: string; expectedFeedId?: string } & Partial<FeedFilters>;

async function answered(request: FeedRequest): Promise<FeedSubscription | null> {
  const data = fixture();
  logTo('calendarSyncRequests', clone(request));
  await passGate(data.calendarSyncGate, wordedBy(calendarSyncTexts));
  const current = data.calendarSubscription ?? null;
  if (request.action === 'save')
    data.calendarSubscription = {
      feedId: current?.feedId ?? 'feed-1',
      token: current?.token ?? 'token-1',
      statuses: request.statuses ?? [],
      activityTypes: request.activityTypes ?? [],
    };
  if (request.action === 'reset' && current)
    data.calendarSubscription = { ...current, feedId: `${current.feedId}-reset`, token: `${current.token}-reset` };
  if (request.action === 'disable') data.calendarSubscription = null;
  return clone(data.calendarSubscription ?? null);
}

export const calendarFeedUrl: typeof Real.calendarFeedUrl = (token) =>
  `https://fixture.supabase.co/functions/v1/calendar-sync/${token}.ics`;

standsInFor<typeof Real>({ loadFeed, saveFeed, resetFeed, disableFeed, calendarFeedUrl });
