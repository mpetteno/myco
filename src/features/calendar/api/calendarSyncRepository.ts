/*
 * The owner's calendar subscription for a garden, read and changed through the calendar-sync
 * Edge Function, and the address of the feed that calendar apps fetch. A change passes the feed id
 * on screen. A save, or turning off a feed that is still live, is refused as a conflict once
 * another feed has replaced it; a reset then answers the current feed, and turning off a feed
 * already gone succeeds quietly. A refusal, or no answer, is the app's error, in the feed's words
 * (calendarSyncErrors.ts). See docs/activities.md, "Calendar sync".
 */

import type { FeedAction, FeedFilters, FeedSubscription } from '@/features/calendar/types/calendarFeed';
import { getSupabaseClient } from '@/shared/supabase/client';
import { resultOf } from '@/shared/supabase/database';

import { calendarSyncTexts } from './calendarSyncErrors';

/** The calendar-sync Edge Function manages the owner's subscription for a garden. */
export async function subscriptionRequest(
  gardenId: string,
  action: FeedAction,
  expectedFeedId?: string,
  filters?: FeedFilters,
): Promise<FeedSubscription | null> {
  return resultOf(
    getSupabaseClient().functions.invoke<FeedSubscription>('calendar-sync', {
      body: { gardenId, action, expectedFeedId, ...filters },
    }),
    calendarSyncTexts,
  );
}

/** The public feed address calendar apps subscribe to. The signed token is the credential. */
export function calendarFeedUrl(token: string): string {
  const base = (import.meta.env.VITE_SUPABASE_URL ?? '').trim().replace(/\/+$/, '');
  return `${base}/functions/v1/calendar-sync/${token}.ics`;
}
