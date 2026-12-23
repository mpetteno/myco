/*
 * Crop ideas for a bed on the advice date. Reads the reference catalogue and the garden's
 * recorded history through their shared queries, again on retry. A read that is made again
 * keeps the last answer on screen. The suggestions are computed in the browser. Both happen only
 * while they are on the screen: a closed panel keeps what it showed and works out nothing.
 * The date defaults to today and nothing is saved.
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
  /** Whether advice is given here at all. */
  enabled: boolean;
  /** Whether it is on the screen now. */
  shown: boolean;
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

/** The bed the advice is for, the area and crop chosen in it, and the catalogues it chooses from. */
export type AdvisedBed = Omit<SuggestionInput, 'date' | 'location' | 'references' | 'history' | 'catalogue'> & {
  catalogue: SuggestionInput['catalogue'] | null;
};

export function useBedSuggestions(context: SuggestionContext, input: AdvisedBed): BedSuggestionState {
  const today = useToday();
  const [chosenDate, setChosenDate] = useState<string | null>(context.initialDate ?? null);
  const { gardenId, location, shown } = context;
  // The bed as the panel last showed it, once the panel is closed.
  const [left, setLeft] = useState<AdvisedBed>();
  if (useChanged([shown]) && !shown) setLeft(input);
  const enabled = context.enabled && (shown || !!left);
  const reading = context.enabled && shown && !!gardenId;
  const referenceLoad = useWithPlantCatalogue(referenceRead, { enabled: reading });
  const historyLoad = useGardenRecords(gardenId, { enabled: reading });
  if (useChanged([gardenId, context.initialDate])) setChosenDate(context.initialDate ?? null);
  const date = chosenDate ?? today;
  const records = historyLoad.records;
  // Kept by hand: it reads every record of the garden.
  const ground = useMemo(() => {
    if (!records) return { observations: null, failed: false };
    try {
      return { observations: groundHistory(records, date), failed: false };
    } catch {
      return { observations: null, failed: true };
    }
  }, [records, date]);
  const { bed, plan, catalogue, mixtures, selectedId, componentId } = shown ? input : (left ?? input);
  const { xCm, yCm, widthCm, lengthCm } = bed;
  const references = referenceLoad.data ?? null;
  const history = ground.observations;
  // Kept by hand: the crop ideas worked out with it, here and in each area's ideas, are kept while it stays the same.
  const forArea = useCallback(
    (areaId: string | null, componentId?: string | null) =>
      enabled && catalogue
        ? suggest({
            // Its place and size, not the bed itself, which is another one after each save of its plan.
            bed: { xCm, yCm, widthCm, lengthCm },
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
    [enabled, xCm, yCm, widthCm, lengthCm, plan, catalogue, mixtures, date, location, references, history],
  );
  // Kept by hand: it works out the crop ideas of the bed.
  const result = useMemo(() => forArea(selectedId, componentId), [forArea, selectedId, componentId]);
  return {
    enabled,
    date,
    setDate: (value: string) => {
      if (parseDay(value)) setChosenDate(value);
    },
    today: () => setChosenDate(null),
    result,
    forArea,
    references,
    loading: (reading && referenceLoad.isPending) || historyLoad.loading,
    referenceError: referenceLoad.isError && referenceLoad.data === undefined,
    historyError: historyLoad.loadFailed || ground.failed,
    retry: () => {
      void referenceLoad.refetch();
      historyLoad.retry();
    },
  };
}
