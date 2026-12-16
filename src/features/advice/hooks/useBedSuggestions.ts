/*
 * Crop ideas for a bed on the advice date. Reads the reference catalogue and the garden's
 * recorded history through their shared queries, again on retry. A read that is made again
 * keeps the last answer on screen. The suggestions are computed in the browser. The date
 * defaults to today and nothing is saved.
 * See docs/suggestions.md, "What is calculated and what is saved".
 */

import { useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState } from 'react';

import { groundHistory } from '@/domain/advice/groundHistory';
import type { SuggestionResult, SuggestionInput } from '@/domain/advice/suggestionEngine';
import { suggest } from '@/domain/advice/suggestionEngine';
import type { ReferenceData } from '@/domain/catalogue/referenceModel';
import type { GardenLocation } from '@/domain/gardens/gardenLocation';
import { dayKey, parseDay } from '@/domain/records/gardenHistory';
import { referenceQuery } from '@/features/catalogue/api/queries';
import { useGardenRecords } from '@/features/records/hooks/useGardenRecords';
import { useChanged } from '@/shared/hooks/useChanged';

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
  context: SuggestionContext | undefined,
  input: Omit<SuggestionInput, 'date' | 'location' | 'references' | 'history' | 'catalogue'> & {
    catalogue: SuggestionInput['catalogue'] | null;
  },
): BedSuggestionState {
  const [today, setToday] = useState(dayKey),
    [override, setOverride] = useState<string | null>(context?.initialDate ?? null);
  const enabled = !!context?.enabled,
    gardenId = context?.gardenId;
  const live = enabled && gardenId;
  const referenceLoad = useQuery({ ...referenceQuery, enabled: !!live });
  const historyLoad = useGardenRecords(live ? gardenId : undefined, context?.revision ?? '');
  if (useChanged([gardenId, context?.initialDate])) setOverride(context?.initialDate ?? null);
  const date = override ?? today;
  const events = historyLoad.events;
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
    // The day may have changed while the window was away. The history is read again by its query.
    const focus = () => setToday(dayKey());
    tick();
    window.addEventListener('focus', focus);
    return () => {
      clearTimeout(timeout);
      window.removeEventListener('focus', focus);
    };
  }, [enabled]);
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
    loading: enabled && ((!!live && referenceLoad.isPending) || historyLoad.loading),
    referenceError: referenceLoad.isError && referenceLoad.data === undefined,
    historyError: historyLoad.error || normalized.failed,
    retry: () => {
      void referenceLoad.refetch();
      historyLoad.retry();
    },
  };
}
