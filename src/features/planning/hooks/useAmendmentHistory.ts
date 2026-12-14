/* Loads the garden's recorded events, so that the amendments of a preparation can show what was spread before. */

import { useEffect, useState } from 'react';

import type { GardenEventSnapshot } from '@/domain/records/gardenHistory';
import { loadSuggestionHistory } from '@/features/actual-state/api/historyRepository';

export function useAmendmentHistory(
  gardenId: string,
  revision: string,
  enabled: boolean,
): { events: readonly GardenEventSnapshot[] | undefined; loading: boolean; error: boolean; retry: () => void } {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{ key: string; events?: readonly GardenEventSnapshot[] }>();
  const key = JSON.stringify([gardenId, revision, attempt]);
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    const retry = () => setAttempt((value) => value + 1);
    window.addEventListener('focus', retry);
    void loadSuggestionHistory(gardenId).then(
      (events) => {
        if (active) setState({ key, events });
      },
      () => {
        if (active) setState({ key });
      },
    );
    return () => {
      active = false;
      window.removeEventListener('focus', retry);
    };
  }, [enabled, gardenId, key]);
  const current = state?.key === key ? state : undefined;
  return {
    events: current?.events,
    loading: !current,
    error: !!current && !current.events,
    retry: () => setAttempt((value) => value + 1),
  };
}
