/*
 * Crop ideas for a bed on the advice date. Reads the reference catalogue and the garden's
 * recorded history through their shared queries, again on retry. A read that is made again
 * keeps the last answer on screen. The suggestions are computed in the browser. The date
 * defaults to today and nothing is saved.
 * See docs/suggestions.md, "What is calculated and what is saved".
 */

import { useCallback, useMemo, useState } from 'react';

import { groundHistory } from '@/domain/advice/groundHistory';
import type { SuggestionResult, SuggestionInput } from '@/domain/advice/suggestionEngine';
import { suggest } from '@/domain/advice/suggestionEngine';
import type { ReferenceTablesWithCrops } from '@/domain/catalogue/referenceTables';
import type { GardenLocation } from '@/domain/gardens/gardenLocation';
import { referenceRead } from '@/features/catalogue/api/queries';
import { useWithPlantCatalogue } from '@/features/catalogue/hooks/useWithPlantCatalogue';
import { useGardenRecords } from '@/features/records/hooks/useGardenRecords';
import { useChanged } from '@/shared/hooks/useChanged';
import { useToday } from '@/shared/hooks/useToday';
import { parseDay } from '@/shared/units/days';

export type SuggestionContext = {
  gardenId: string;
  location?: GardenLocation;
  enabled: boolean;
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
  references: ReferenceTablesWithCrops | null;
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
  const today = useToday();
  const [override, setOverride] = useState<string | null>(context?.initialDate ?? null);
  const enabled = !!context?.enabled,
    gardenId = context?.gardenId;
  const live = enabled && gardenId;
  const referenceLoad = useWithPlantCatalogue(referenceRead, { enabled: !!live });
  const historyLoad = useGardenRecords(live ? gardenId : undefined);
  if (useChanged([gardenId, context?.initialDate])) setOverride(context?.initialDate ?? null);
  const date = override ?? today;
  const records = historyLoad.records;
  // Kept by hand: it reads every record of the garden.
  const normalized = useMemo(() => {
    if (!records) return { observations: null, failed: false };
    try {
      return { observations: groundHistory(records, date), failed: false };
    } catch {
      return { observations: null, failed: true };
    }
  }, [records, date]);
  const { bed, plan, catalogue, mixtures, selectedId, componentId } = input;
  const references = referenceLoad.data ?? null;
  const history = normalized.observations;
  const location = context?.location;
  // Kept by hand: the crop ideas worked out with it, here and in each area's ideas, are kept while it stays the same.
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
  // Kept by hand: it works out the crop ideas of the bed.
  const result = useMemo(() => forArea(selectedId, componentId), [forArea, selectedId, componentId]);
  return {
    enabled,
    date,
    setDate: (value: string) => {
      if (parseDay(value)) setOverride(value);
    },
    today: () => setOverride(null),
    result,
    forArea,
    references,
    loading: enabled && ((!!live && referenceLoad.isPending) || historyLoad.loading),
    referenceError: referenceLoad.isError && referenceLoad.data === undefined,
    historyError: historyLoad.loadFailed || normalized.failed,
    retry: () => {
      void referenceLoad.refetch();
      historyLoad.retry();
    },
  };
}
