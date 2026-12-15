/*
 * The owner's calendar subscription for a garden, read and changed through the calendar-sync
 * Edge Function, and the address of the feed that calendar apps fetch. A change passes the id of
 * the subscription on screen, and is refused once another has replaced it. A refusal is thrown
 * as the function returns it. See docs/activities.md, "Calendar sync".
 */

import type { ActivityType, CalendarStatus } from '@/domain/activities/workModel';
import { getSupabaseClient } from '@/shared/supabase/client';

export type Filters = { statuses: readonly CalendarStatus[]; activityTypes: readonly ActivityType[] };
export type Subscription = Filters & { id: string; token: string };
export type Action = 'load' | 'save' | 'reset' | 'disable';

/** The calendar-sync Edge Function manages the owner's subscription for a garden. */
export async function subscriptionRequest(
  gardenId: string,
  action: Action,
  expectedId?: string,
  filters?: Filters,
): Promise<Subscription | null> {
  const { data, error } = await getSupabaseClient().functions.invoke<Subscription>('calendar-sync', {
    body: { gardenId, action, expectedId, ...filters },
  });
  if (error) throw error;
  return data;
}

/** The public feed address calendar apps subscribe to. The signed token is the credential. */
export function calendarFeedUrl(token: string): string {
  const base = (import.meta.env.VITE_SUPABASE_URL ?? '').trim().replace(/\/+$/, '');
  return `${base}/functions/v1/calendar-sync/${token}.ics`;
}
