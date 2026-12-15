/*
 * Crop ideas for a bed on the advice date. Loads the reference catalogue, again on retry, and
 * the garden's recorded history, again when the revision changes, on retry and when the window
 * regains focus while the screen is shown. A reload keeps the last answer on screen. The
 * suggestions are computed in the browser. The date defaults to today and nothing is saved.
 * See docs/suggestions.md, "What is calculated and what is saved".
 */

import { useCallback, useContext, useEffect, useMemo, useState } from 'react';

import { groundHistory } from '@/domain/advice/groundHistory';
import type { SuggestionResult, SuggestionInput } from '@/domain/advice/suggestionEngine';
import { suggest } from '@/domain/advice/suggestionEngine';
import type { ReferenceData } from '@/domain/catalogue/referenceModel';
import type { GardenLocation } from '@/domain/gardens/gardenLocation';
import { dayKey, parseDay } from '@/domain/records/gardenHistory';
import { loadSuggestionHistory } from '@/features/actual-state/api/historyRepository';
import { loadReferenceData } from '@/features/catalogue/reference/api/referenceRepository';
import { useChanged } from '@/shared/hooks/useChanged';
import { useLastGoodLoad } from '@/shared/hooks/useLastGoodLoad';
import { useLatest } from '@/shared/hooks/useLatest';
import { ScreenShownScope } from '@/shared/navigation/ScreenShownScope';

export type SuggestionContext = {
  gardenId: string;
  location?: GardenLocation;
  enabled: boolean;
  revision: string;
  initialDate?: string;
};

/** Planting suggestions for a bed on a chosen day. */
export type BedSuggestionState = {
  enabled: boolean;
  date: string;
  setDate: (value: string) => void;
  today: () => void;
  result: SuggestionResult | null;
  forArea: (areaId: string | null, componentId?: string | null) => SuggestionResult | null;
  references: ReferenceData | null;
  loading: boolean;
  referenceError: boolean;
  historyError: boolean;
  retry: () => void;
};

export function useBedSuggestions(
  userId: string,
  context: SuggestionContext | undefined,
  input: Omit<SuggestionInput, 'date' | 'location' | 'references' | 'history' | 'catalogue'> & {
    catalogue: SuggestionInput['catalogue'] | null;
  },
  referenceAttempt: number,
): BedSuggestionState {
  const [today, setToday] = useState(dayKey),
    [override, setOverride] = useState<string | null>(context?.initialDate ?? null);
  const [attempt, setAttempt] = useState(0),
    [focusVersion, setFocusVersion] = useState(0);
  const enabled = !!context?.enabled,
    gardenId = context?.gardenId;
  const shown = useLatest(useContext(ScreenShownScope));
  const live = enabled && gardenId;
  const referenceLoad = useLastGoodLoad(live ? userId : undefined, `${attempt}:${referenceAttempt}`, () =>
    loadReferenceData(userId),
  );
  const historyLoad = useLastGoodLoad(
    live ? `${userId}:${gardenId}` : undefined,
    `${context?.revision}:${attempt}:${focusVersion}`,
    () => loadSuggestionHistory(gardenId!),
  );
  if (useChanged([gardenId, context?.initialDate])) setOverride(context?.initialDate ?? null);
  const date = override ?? today;
  const events = historyLoad.data;
  const normalized = useMemo(() => {
    if (!events) return { observations: null, failed: false };
    try {
      return { observations: groundHistory(events, date), failed: false };
    } catch {
      return { observations: null, failed: true };
    }
  }, [events, date]);
  const { bed, plan, catalogue, mixtures, selectedId, componentId } = input;
  const references = referenceLoad.data ?? null;
  const history = normalized.observations;
  const location = context?.location;
  const forArea = useCallback(
    (areaId: string | null, componentId?: string | null) =>
      enabled && catalogue
        ? suggest({
            bed,
            plan,
            selectedId: areaId,
            componentId,
            catalogue,
            mixtures,
            date,
            location,
            references,
            history,
          })
        : null,
    [enabled, bed, plan, catalogue, mixtures, date, location, references, history],
  );
  const result = useMemo(() => forArea(selectedId, componentId), [forArea, selectedId, componentId]);
  useEffect(() => {
    if (!enabled) return;
    let timeout: ReturnType<typeof setTimeout>;
    function tick() {
      setToday(dayKey());
      const next = new Date();
      next.setHours(24, 0, 0, 0);
      timeout = setTimeout(tick, Math.max(1, next.getTime() - Date.now()));
    }
    // Only the garden's history is read again, and not while the screen is hidden.
    function focus() {
      setToday(dayKey());
      if (shown.current) setFocusVersion((v) => v + 1);
    }
    tick();
    window.addEventListener('focus', focus);
    return () => {
      clearTimeout(timeout);
      window.removeEventListener('focus', focus);
    };
  }, [enabled, shown]);
  return {
    enabled,
    date,
    setDate: (value: string) => {
      if (parseDay(value)) setOverride(value);
    },
    today: () => {
      setToday(dayKey());
      setOverride(null);
    },
    result,
    forArea,
    references,
    loading: enabled && (referenceLoad.loading || historyLoad.loading),
    referenceError: referenceLoad.error,
    historyError: historyLoad.error || normalized.failed,
    retry: () => setAttempt((n) => n + 1),
  };
}
