/*
 * Loads the garden's recorded events, so that the amendments of a preparation can show what was
 * spread before: again when the revision changes, on retry and when the window regains focus
 * while the screen is shown. A reload keeps the last events on screen, so the suggestion and the
 * amount typed in it stay.
 */

import { useContext, useEffect, useState } from 'react';

import type { GardenEventSnapshot } from '@/domain/records/gardenHistory';
import { loadSuggestionHistory } from '@/features/actual-state/api/historyRepository';
import { useLastGoodLoad } from '@/shared/hooks/useLastGoodLoad';
import { useLatest } from '@/shared/hooks/useLatest';
import { ScreenShownScope } from '@/shared/navigation/ScreenShownScope';

/** The garden's recorded events as the amendments read them: the last ones loaded, and the state of the load. */
export type AmendmentHistoryState = {
  events: readonly GardenEventSnapshot[] | undefined;
  loading: boolean;
  error: boolean;
  retry: () => void;
};

export function useAmendmentHistory(gardenId: string, revision: string, enabled: boolean): AmendmentHistoryState {
  const [attempt, setAttempt] = useState(0);
  const shown = useLatest(useContext(ScreenShownScope));
  const history = useLastGoodLoad(enabled ? gardenId : undefined, JSON.stringify([revision, attempt]), () =>
    loadSuggestionHistory(gardenId),
  );
  useEffect(() => {
    if (!enabled) return;
    const reload = () => {
      if (shown.current) setAttempt((value) => value + 1);
    };
    window.addEventListener('focus', reload);
    return () => window.removeEventListener('focus', reload);
  }, [enabled, shown]);
  return {
    events: history.data,
    loading: history.loading,
    error: history.error,
    retry: () => setAttempt((value) => value + 1),
  };
}
