/*
 * Crop ideas for a bed on the advice date. Loads the reference catalogue and the garden's
 * recorded history, again when the revision changes, the window regains focus or retry is called,
 * and computes the suggestions in the browser. The date defaults to today and nothing is saved.
 * See docs/suggestions.md, "What is calculated and what is saved".
 */

import { useCallback, useEffect, useMemo, useState } from 'react';

import { groundHistory } from '@/domain/advice/groundHistory';
import type { SuggestionResult, SuggestionInput } from '@/domain/advice/suggestionEngine';
import { suggest } from '@/domain/advice/suggestionEngine';
import type { ReferenceData } from '@/domain/catalogue/referenceModel';
import type { GardenLocation } from '@/domain/gardens/gardenLocation';
import type { GardenEventSnapshot } from '@/domain/records/gardenHistory';
import { dayKey, parseDay } from '@/domain/records/gardenHistory';
import { loadSuggestionHistory } from '@/features/actual-state/api/historyRepository';
import { loadReferenceData } from '@/features/catalogue/reference/api/referenceRepository';
import { useChanged } from '@/shared/hooks/useChanged';

type LoadState = {
  key: string;
  loading: boolean;
  references: ReferenceData | null;
  events: readonly GardenEventSnapshot[] | null;
  referenceError: boolean;
  historyError: boolean;
};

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
  const [state, setState] = useState<LoadState | null>(null);
  const enabled = !!context?.enabled,
    gardenId = context?.gardenId;
  const key = `${userId}:${gardenId}:${context?.revision}:${attempt}:${referenceAttempt}:${focusVersion}:${enabled}`;
  if (useChanged([gardenId, context?.initialDate])) setOverride(context?.initialDate ?? null);
  const date = override ?? today;
  // A new key loads again: show the loading state from the first render for it.
  if (useChanged([key]) && enabled && gardenId) setState(loadingState(key));
  const validState = state?.key === key ? state : null;
  const events = validState?.events;
  const normalized = useMemo(() => {
    if (!events) return { observations: null, failed: false };
    try {
      return { observations: groundHistory(events, date), failed: false };
    } catch {
      return { observations: null, failed: true };
    }
  }, [events, date]);
  const { bed, plan, catalogue, mixtures, selectedId, componentId } = input;
  const references = validState?.references ?? null;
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
    function focus() {
      setToday(dayKey());
      setFocusVersion((v) => v + 1);
    }
    tick();
    window.addEventListener('focus', focus);
    return () => {
      clearTimeout(timeout);
      window.removeEventListener('focus', focus);
    };
  }, [enabled]);
  useEffect(() => {
    if (!enabled || !gardenId) return;
    let alive = true;
    void Promise.allSettled([loadReferenceData(userId), loadSuggestionHistory(gardenId)]).then(
      ([references, history]) => {
        if (!alive) return;
        setState({
          key,
          loading: false,
          references: references.status === 'fulfilled' ? references.value : null,
          events: history.status === 'fulfilled' ? history.value : null,
          referenceError: references.status === 'rejected',
          historyError: history.status === 'rejected',
        });
      },
    );
    return () => {
      alive = false;
    };
  }, [enabled, gardenId, userId, key]);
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
    loading: enabled && (!validState || validState.loading),
    referenceError: validState?.referenceError ?? false,
    historyError: (validState?.historyError ?? false) || normalized.failed,
    retry: () => setAttempt((n) => n + 1),
  };
}

function loadingState(key: string): LoadState {
  return { key, loading: true, references: null, events: null, referenceError: false, historyError: false };
}
