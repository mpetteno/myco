/*
 * The owner's calendar subscription for a garden, read and changed through the calendar-sync
 * Edge Function, and the address of the feed that calendar apps fetch. A change passes the feed id
 * on screen. A save, or turning off a feed that is still live, is refused once another feed has
 * replaced it; a reset then answers the current feed, and turning off a feed already gone succeeds
 * quietly. A refusal, or no answer, is the app's error. See docs/activities.md, "Calendar sync".
 */

import type { ActivityType, CalendarStatus } from '@/domain/activities/workModel';
import { getSupabaseClient } from '@/shared/supabase/client';
import { resultOf } from '@/shared/supabase/database';

export type Filters = { statuses: readonly CalendarStatus[]; activityTypes: readonly ActivityType[] };
export type Subscription = Filters & { feedId: string; token: string };
export type Action = 'load' | 'save' | 'reset' | 'disable';

/** The calendar-sync Edge Function manages the owner's subscription for a garden. */
export async function subscriptionRequest(
  gardenId: string,
  action: Action,
  expectedFeedId?: string,
  filters?: Filters,
): Promise<Subscription | null> {
  return resultOf(
    getSupabaseClient().functions.invoke<Subscription>('calendar-sync', {
      body: { gardenId, action, expectedFeedId, ...filters },
    }),
  );
}

/** The public feed address calendar apps subscribe to. The signed token is the credential. */
export function calendarFeedUrl(token: string): string {
  const base = (import.meta.env.VITE_SUPABASE_URL ?? '').trim().replace(/\/+$/, '');
  return `${base}/functions/v1/calendar-sync/${token}.ics`;
}
