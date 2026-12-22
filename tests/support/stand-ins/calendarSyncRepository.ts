/*
 * The stand-in for calendarSyncRepository in the UI tests: the garden's feed is the fixture's
 * `calendarSubscription`, each request is logged in `calendarSyncRequests`, and
 * `calendarSyncGate` can hold or fail it, failing in the feed's words. A change answers a new feed as the function does: a
 * save keeps the feed id and takes the filters, a reset gives a new feed id and token, a disable none.
 */

import { calendarSyncTexts } from '@/features/calendar/api/calendarSyncErrors';
import type * as Real from '@/features/calendar/api/calendarSyncRepository';

import { wordedBy } from './failures';
import { clone, fixture, logTo, passGate, standsInFor } from './fixture';

export const subscriptionRequest: typeof Real.subscriptionRequest = async (
  gardenId,
  action,
  expectedFeedId,
  filters,
) => {
  const data = fixture();
  logTo('calendarSyncRequests', clone({ gardenId, action, expectedFeedId, ...filters }));
  await passGate(data.calendarSyncGate, wordedBy(calendarSyncTexts));
  const current = data.calendarSubscription ?? null;
  if (action === 'save')
    data.calendarSubscription = {
      feedId: current?.feedId ?? 'feed-1',
      token: current?.token ?? 'token-1',
      statuses: filters?.statuses ?? [],
      activityTypes: filters?.activityTypes ?? [],
    };
  if (action === 'reset' && current)
    data.calendarSubscription = { ...current, feedId: `${current.feedId}-reset`, token: `${current.token}-reset` };
  if (action === 'disable') data.calendarSubscription = null;
  return clone(data.calendarSubscription ?? null);
};

export const calendarFeedUrl: typeof Real.calendarFeedUrl = (token) =>
  `https://fixture.supabase.co/functions/v1/calendar-sync/${token}.ics`;

standsInFor<typeof Real>({ subscriptionRequest, calendarFeedUrl });
