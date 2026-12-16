/*
 * The calendar feed of one garden: loads its subscription, keeps the filters being edited, and
 * sends a save, reset or disable. A failed request leaves the last loaded state in place.
 * See docs/activities.md.
 */

import { useEffect, useState } from 'react';

import { activityTypes } from '@/domain/activities/workModel';
import { subscriptionRequest } from '@/features/calendar/api/calendarSyncRepository';
import type { Action, Filters, Subscription } from '@/features/calendar/api/calendarSyncRepository';

// Planned work of every type, the filters of a feed that does not exist yet.
const defaultFilters: Filters = { statuses: ['planned'], activityTypes: [...activityTypes] };

/** The garden's feed, the filters being edited and the request in flight. */
export type CalendarSubscription = {
  /** Undefined until the first load ends; null when the garden has no feed. */
  readonly subscription: Subscription | null | undefined;
  readonly filters: Filters;
  readonly setFilters: (update: (current: Filters) => Filters) => void;
  readonly pending: boolean;
  readonly error: boolean;
  readonly reload: () => void;
  /** Sends the action; `onDone` runs with the new state when it succeeds. Rejects, with the error noted, when it fails. */
  readonly request: (action: Exclude<Action, 'load'>, onDone: () => void) => Promise<void>;
};

export function useCalendarSubscription(gardenId: string): CalendarSubscription {
  // The React Compiler cannot compile this: a `try` with `finally`.
  'use no memo';
  const [subscription, setSubscription] = useState<Subscription | null>();
  const [filters, setFilters] = useState(defaultFilters);
  const [pending, setPending] = useState(true);
  const [retry, setRetry] = useState(0);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    void subscriptionRequest(gardenId, 'load')
      .then((result) => {
        if (!active) return;
        setSubscription(result);
        setFilters(result ?? defaultFilters);
      })
      .catch(() => {
        if (active) setError(true);
      })
      .finally(() => {
        if (active) setPending(false);
      });
    return () => {
      active = false;
    };
  }, [gardenId, retry]);

  function reload() {
    setPending(true);
    setError(false);
    setRetry((value) => value + 1);
  }

  async function request(action: Exclude<Action, 'load'>, onDone: () => void) {
    setPending(true);
    setError(false);
    try {
      const result = await subscriptionRequest(
        gardenId,
        action,
        subscription?.feedId,
        action === 'save' ? { statuses: filters.statuses, activityTypes: filters.activityTypes } : undefined,
      );
      setSubscription(result);
      setFilters(result ?? defaultFilters);
      onDone();
    } catch (problem) {
      setError(true);
      throw problem;
    } finally {
      setPending(false);
    }
  }

  return { subscription, filters, setFilters, pending, error, reload, request };
}
