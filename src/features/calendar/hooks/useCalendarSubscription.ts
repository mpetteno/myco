/*
 * The calendar feed of one garden: its subscription read as a query, the filters being edited,
 * and a save, reset or disable sent through useSave. A change answers the new feed, which
 * replaces the one read; a read that started before it answered gives way. A change refused
 * because the feed changed since it was loaded reads the feed again before the sheet says so,
 * and drops the edit. The reads the person asks for, Reload and that one, hold the sheet while
 * they run and say why they failed; a read the app makes on its own, on a focus or a reconnect,
 * fails quietly once the sheet has loaded. See docs/activities.md,
 * "Calendar sync", and docs/architecture.md, "Loaded data".
 */

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { activityTypes } from '@/domain/activities/activities';
import type { ActivityType } from '@/domain/activities/activities';
import type { CalendarStatus } from '@/domain/calendar/calendarEntries';
import { calendarFeedUrl, disableFeed, resetFeed, saveFeed } from '@/features/calendar/api/calendarSyncRepository';
import { calendarFeedKey, calendarFeedQuery } from '@/features/calendar/api/queries';
import type { FeedChange, FeedFilters, FeedSubscription } from '@/features/calendar/types/calendarFeed';
import { toDataError } from '@/shared/errors/dataError';
import type { DataError } from '@/shared/errors/dataError';
import { useSave } from '@/shared/hooks/useSave';

// Planned work of every type, the filters of a feed that does not exist yet.
const defaultFilters: FeedFilters = { statuses: ['planned'], activityTypes: [...activityTypes] };

// The filters edited and the feed read when they were: a feed read again with other values drops them.
type Draft = { readonly from: FeedSubscription | null; readonly filters: FeedFilters };

// A change: the feed it was made against, and the filters shown, which a save sends.
type Sent = {
  readonly action: FeedChange;
  readonly expectedFeedId: string | undefined;
  readonly filters: FeedFilters;
};

/** The garden's feed, the filters being edited and the request in flight. */
export type CalendarSubscription = {
  /** Undefined until the first load ends; null when the garden has no feed. */
  readonly subscription: FeedSubscription | null | undefined;
  /** The address calendar apps subscribe to; empty with no feed. */
  readonly link: string;
  readonly filters: FeedFilters;
  readonly toggleStatus: (status: CalendarStatus) => void;
  readonly toggleType: (type: ActivityType) => void;
  /** Ticks every type, or none when every one is ticked. */
  readonly toggleAllTypes: () => void;
  /** A change or a read the person asked for runs, or the first load has not answered. */
  readonly pending: boolean;
  /** Why the last change, or a read with nothing to show or that the person asked for, failed. */
  readonly failure: DataError | undefined;
  /** Drops the edit and the failure of a change, and reads the feed again. */
  readonly reload: () => void;
  /** Sends the change; `onDone` runs with the new state when it succeeds. Rejects with the failure when it fails. */
  readonly request: (action: FeedChange, onDone: () => void) => Promise<void>;
};

export function useCalendarSubscription(gardenId: string): CalendarSubscription {
  const client = useQueryClient();
  const feed = useQuery(calendarFeedQuery(gardenId));
  const [draft, setDraft] = useState<Draft>();
  // Reads the feed again, failing as the read fails.
  const readAgain = () =>
    client.refetchQueries({ queryKey: calendarFeedKey(gardenId), exact: true }, { throwOnError: true });
  const reading = useSave<void, void>({ name: 'calendarFeedRead', save: readAgain });
  const saving = useSave<Sent, FeedSubscription | null>({
    name: 'calendarFeed',
    save: async (sent) => {
      const result = await sendChange(gardenId, sent).catch(async (problem: unknown) => {
        const failure = toDataError(problem);
        // The sheet says the feed changed once it shows the feed as it is; a failed read says why instead.
        if (failure.kind === 'conflict') await readAgain();
        throw failure;
      });
      // A read that started before the change answered may hold the feed as it was.
      await client.cancelQueries({ queryKey: calendarFeedKey(gardenId), exact: true });
      client.setQueryData(calendarFeedKey(gardenId), result);
      return result;
    },
  });
  const subscription = feed.data;
  // A read the person asked for says why it failed until a read answers; one the app made on its
  // own, only while the sheet has nothing to show.
  const readFailure =
    feed.isError && !reading.pending && (subscription === undefined || reading.failure)
      ? toDataError(feed.error)
      : undefined;
  const filters = shown(draft, subscription);

  // From the draft as it is when the change applies: two presses in one tick both count.
  function edit(change: (current: FeedFilters) => FeedFilters) {
    if (subscription !== undefined)
      setDraft((current) => ({ from: subscription, filters: change(shown(current, subscription)) }));
  }

  function reload() {
    setDraft(undefined);
    saving.clear();
    void reading.run();
  }

  async function request(action: FeedChange, onDone: () => void) {
    reading.clear();
    const outcome = await saving.run({
      action,
      expectedFeedId: subscription?.feedId,
      filters: { statuses: filters.statuses, activityTypes: filters.activityTypes },
    });
    if (outcome.status === 'busy') return;
    if (outcome.status === 'failed') {
      if (outcome.failure.kind === 'conflict') setDraft(undefined);
      throw outcome.failure;
    }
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
    pending: saving.pending || reading.pending || (feed.isFetching && subscription === undefined),
    failure: saving.failure ?? readFailure,
    reload,
    request,
  };
}

// The filters on screen: the draft while it was edited from the feed read, else the feed's own.
function shown(draft: Draft | undefined, subscription: FeedSubscription | null | undefined): FeedFilters {
  return draft && draft.from === subscription ? draft.filters : (subscription ?? defaultFilters);
}

function toggle<T>(values: readonly T[], item: T): readonly T[] {
  return values.includes(item) ? values.filter((value) => value !== item) : [...values, item];
}

function sendChange(gardenId: string, { action, expectedFeedId, filters }: Sent): Promise<FeedSubscription | null> {
  if (action === 'save') return saveFeed(gardenId, expectedFeedId, filters);
  return action === 'reset' ? resetFeed(gardenId, expectedFeedId) : disableFeed(gardenId, expectedFeedId);
}
