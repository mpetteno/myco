/*
 * Crop ideas for a bed in the season being planned. Reads the reference catalogue and the garden's
 * recorded history through their shared queries, again on retry. A read that is made again
 * keeps the last answer on screen. The suggestions are computed in the browser. Both happen only
 * while they are on the screen: a closed panel keeps what it showed and works out nothing.
 * The season defaults to the one usually planned at this time of year, and nothing is saved.
 * See docs/suggestions.md, "What is calculated and what is saved".
 */

import { useCallback, useMemo, useState } from 'react';

import { adviceDay, comingPeriod, monthsOf, periodOf } from '@/domain/advice/advicePeriod';
import type { AdvicePeriod } from '@/domain/advice/advicePeriod';
import { groundHistory } from '@/domain/advice/groundHistory';
import { groundStory } from '@/domain/advice/groundStory';
import type { GroundStory } from '@/domain/advice/groundStory';
import type { SuggestionResult, SuggestionInput } from '@/domain/advice/suggestionEngine';
import { suggest } from '@/domain/advice/suggestionEngine';
import type { ReferenceTablesWithCrops } from '@/domain/catalogue/referenceTables';
import type { GardenLocation } from '@/domain/gardens/gardenLocation';
import type { PlanArea } from '@/domain/layout/areaPlan';
import { referenceRead } from '@/features/catalogue/api/queries';
import { useWithPlantCatalogue } from '@/features/catalogue/hooks/useWithPlantCatalogue';
import { useGardenRecords } from '@/features/records/hooks/useGardenRecords';
import { useChanged } from '@/shared/hooks/useChanged';
import { useToday } from '@/shared/hooks/useToday';

export type SuggestionContext = {
  gardenId: string;
  location?: GardenLocation;
  /** Whether advice is given here at all. */
  enabled: boolean;
  /** Whether it is on the screen now. */
  shown: boolean;
  /** A day of the season to open with. */
  initialDate?: string;
};

/** Planting suggestions for a bed in a chosen season. */
export type BedSuggestionState = {
  enabled: boolean;
  period: AdvicePeriod;
  setPeriod: (period: AdvicePeriod) => void;
  /** The day of the season the advice is worked out on. */
  date: string;
  result: SuggestionResult | null;
  forArea: (areaId: string | null, componentId?: string | null) => SuggestionResult | null;
  /** What the ground of an area has had, without working out its ideas. */
  storyOf: (area: PlanArea) => GroundStory | null;
  references: ReferenceTablesWithCrops | null;
  loading: boolean;
  referenceError: boolean;
  historyError: boolean;
  retry: () => void;
};

/** The bed the advice is for, the area and crop chosen in it, and the catalogues it chooses from. */
export type AdvisedBed = Omit<
  SuggestionInput,
  'date' | 'months' | 'location' | 'references' | 'history' | 'catalogue'
> & {
  catalogue: SuggestionInput['catalogue'] | null;
};

export function useBedSuggestions(context: SuggestionContext, input: AdvisedBed): BedSuggestionState {
  const today = useToday();
  const [chosen, setChosen] = useState<AdvicePeriod | null>(null);
  const { gardenId, location, shown } = context;
  // The bed as the panel last showed it, once the panel is closed.
  const [left, setLeft] = useState<AdvisedBed>();
  if (useChanged([shown]) && !shown) setLeft(input);
  const enabled = context.enabled && (shown || !!left);
  const reading = context.enabled && shown && !!gardenId;
  const referenceLoad = useWithPlantCatalogue(referenceRead, { enabled: reading });
  const historyLoad = useGardenRecords(gardenId, { enabled: reading });
  if (useChanged([gardenId, context.initialDate])) setChosen(null);
  const period = chosen ?? (context.initialDate ? periodOf(context.initialDate) : comingPeriod(today));
  const date = adviceDay(period, today);
  const months = monthsOf(period);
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
            months,
            location,
            references,
            history,
          })
        : null,
    [enabled, xCm, yCm, widthCm, lengthCm, plan, catalogue, mixtures, date, months, location, references, history],
  );
  // Kept by hand: each area's story is kept while it stays the same.
  const storyOf = useCallback(
    (area: PlanArea) => {
      if (!enabled || !history) return null;
      const target = { xCm: xCm + area.xCm, yCm: yCm + area.yCm, widthCm: area.widthCm, lengthCm: area.lengthCm };
      return groundStory(history, [target], { references, date });
    },
    [enabled, xCm, yCm, history, references, date],
  );
  // Kept by hand: it works out the crop ideas of the bed.
  const result = useMemo(() => forArea(selectedId, componentId), [forArea, selectedId, componentId]);
  return {
    enabled,
    period,
    setPeriod: (next: AdvicePeriod) => setChosen(next),
    date,
    result,
    forArea,
    storyOf,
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
