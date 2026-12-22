/*
 * The owner's calendar subscription for a garden, read and changed through the calendar-sync
 * Edge Function, and the address of the feed that calendar apps fetch. A change passes the feed id
 * on screen. A save, or turning off a feed that is still live, is refused as a conflict once
 * another feed has replaced it; a reset then answers the current feed, and turning off a feed
 * already gone succeeds quietly. A refusal, or no answer, is the app's error, in the feed's words
 * (calendarSyncErrors.ts). See docs/activities.md, "Calendar sync".
 */

import type { FeedChange, FeedFilters, FeedSubscription } from '@/features/calendar/types/calendarFeed';
import { getSupabaseClient } from '@/shared/supabase/client';
import { resultOf } from '@/shared/supabase/database';

import { calendarSyncTexts } from './calendarSyncErrors';

// What the calendar-sync Edge Function is asked: the feed, or one of its changes.
type FeedRequest = { gardenId: string; action: 'load' | FeedChange; expectedFeedId?: string } & Partial<FeedFilters>;

/** The garden's feed; null when it has none. */
export function loadFeed(gardenId: string): Promise<FeedSubscription | null> {
  return feedRequest({ gardenId, action: 'load' });
}

/** Changes what the feed syncs, or starts the garden's first feed. */
export function saveFeed(
  gardenId: string,
  expectedFeedId: string | undefined,
  filters: FeedFilters,
): Promise<FeedSubscription | null> {
  return feedRequest({ gardenId, action: 'save', expectedFeedId, ...filters });
}

/** Gives the feed a new address: the old one stops working. */
export function resetFeed(gardenId: string, expectedFeedId: string | undefined): Promise<FeedSubscription | null> {
  return feedRequest({ gardenId, action: 'reset', expectedFeedId });
}

/** Turns the feed off. */
export function disableFeed(gardenId: string, expectedFeedId: string | undefined): Promise<FeedSubscription | null> {
  return feedRequest({ gardenId, action: 'disable', expectedFeedId });
}

/** The public feed address calendar apps subscribe to. The signed token is the credential. */
export function calendarFeedUrl(token: string): string {
  const base = (import.meta.env.VITE_SUPABASE_URL ?? '').trim().replace(/\/+$/, '');
  return `${base}/functions/v1/calendar-sync/${token}.ics`;
}

async function feedRequest(body: FeedRequest): Promise<FeedSubscription | null> {
  return resultOf(getSupabaseClient().functions.invoke<FeedSubscription>('calendar-sync', { body }), calendarSyncTexts);
}
