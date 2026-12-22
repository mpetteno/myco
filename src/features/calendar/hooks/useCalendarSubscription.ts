/*
 * The calendar feed of one garden: its subscription read as a query, the filters being edited,
 * and a save, reset or disable sent through useSave. A change answers the new feed, which is
 * kept as the one read. A change refused because another device replaced the feed drops the
 * edit and reads the feed again, so the sheet shows it as it is. A failure is kept as a value
 * for the sheet to word. See docs/activities.md, "Calendar sync".
 */

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { activityTypes } from '@/domain/activities/workModel';
import type { ActivityType, CalendarStatus } from '@/domain/activities/workModel';
import { calendarFeedUrl, subscriptionRequest } from '@/features/calendar/api/calendarSyncRepository';
import { calendarFeedKey, calendarFeedQuery } from '@/features/calendar/api/queries';
import type { Change, Filters, Subscription } from '@/features/calendar/types/calendarFeed';
import { toDataError } from '@/shared/errors/dataError';
import type { DataError } from '@/shared/errors/dataError';
import { useSave } from '@/shared/hooks/useSave';

// Planned work of every type, the filters of a feed that does not exist yet.
const defaultFilters: Filters = { statuses: ['planned'], activityTypes: [...activityTypes] };

// The filters edited and the feed read when they were: a feed read again with other values drops them.
type Draft = { readonly from: Subscription | null; readonly filters: Filters };

// What one change sends: the feed it was made against, and for a save the filters.
type Sent = { readonly action: Change; readonly expectedFeedId: string | undefined; readonly filters?: Filters };

/** The garden's feed, the filters being edited and the request in flight. */
export type CalendarSubscription = {
  /** Undefined until the first load ends; null when the garden has no feed. */
  readonly subscription: Subscription | null | undefined;
  /** The address calendar apps subscribe to; empty with no feed. */
  readonly link: string;
  readonly filters: Filters;
  readonly toggleStatus: (status: CalendarStatus) => void;
  readonly toggleType: (type: ActivityType) => void;
  /** Ticks every type, or none when every one is ticked. */
  readonly toggleAllTypes: () => void;
  /** A change runs, or the first load has not answered. */
  readonly pending: boolean;
  /** Why the last load or change failed. */
  readonly failure: DataError | undefined;
  /** Drops the edit and the failure, and reads the feed again. */
  readonly reload: () => void;
  /** Sends the change; `onDone` runs with the new state when it succeeds. Rejects with the failure when it fails. */
  readonly request: (action: Change, onDone: () => void) => Promise<void>;
};

export function useCalendarSubscription(gardenId: string): CalendarSubscription {
  const client = useQueryClient();
  const feed = useQuery(calendarFeedQuery(gardenId));
  const [draft, setDraft] = useState<Draft>();
  const saving = useSave<Sent, Subscription | null>({
    name: 'calendarFeed',
    save: ({ action, expectedFeedId, filters }) => subscriptionRequest(gardenId, action, expectedFeedId, filters),
  });
  const subscription = feed.data;
  const filters = shown(draft, subscription);

  // From the draft as it is when the change applies: two presses in one tick both count.
  function edit(change: (current: Filters) => Filters) {
    if (subscription !== undefined)
      setDraft((current) => ({ from: subscription, filters: change(shown(current, subscription)) }));
  }

  function reload() {
    setDraft(undefined);
    saving.clear();
    void feed.refetch();
  }

  async function request(action: Change, onDone: () => void) {
    const outcome = await saving.run({
      action,
      expectedFeedId: subscription?.feedId,
      ...(action === 'save' ? { filters: { statuses: filters.statuses, activityTypes: filters.activityTypes } } : {}),
    });
    if (outcome.status === 'busy') return;
    if (outcome.status === 'failed') {
      if (outcome.failure.kind === 'conflict') {
        setDraft(undefined);
        void client.invalidateQueries({ queryKey: calendarFeedKey(gardenId) });
      }
      throw outcome.failure;
    }
    client.setQueryData(calendarFeedKey(gardenId), outcome.result);
    setDraft(undefined);
    onDone();
  }

  return {
    subscription,
    link: subscription ? calendarFeedUrl(subscription.token) : '',
    filters,
    toggleStatus: (status) => edit((current) => ({ ...current, statuses: toggle(current.statuses, status) })),
    toggleType: (type) => edit((current) => ({ ...current, activityTypes: toggle(current.activityTypes, type) })),
    toggleAllTypes: () =>
      edit((current) => ({
        ...current,
        activityTypes: current.activityTypes.length === activityTypes.length ? [] : [...activityTypes],
      })),
    pending: saving.pending || (feed.isFetching && subscription === undefined),
    failure: saving.failure ?? (feed.error ? toDataError(feed.error) : undefined),
    reload,
    request,
  };
}

// The filters on screen: the draft while it was edited from the feed read, else the feed's own.
function shown(draft: Draft | undefined, subscription: Subscription | null | undefined): Filters {
  return draft && draft.from === subscription ? draft.filters : (subscription ?? defaultFilters);
}

function toggle<T>(values: readonly T[], item: T): readonly T[] {
  return values.includes(item) ? values.filter((value) => value !== item) : [...values, item];
}
