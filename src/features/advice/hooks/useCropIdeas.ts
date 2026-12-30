/*
 * The crop ideas of one area in the garden's advice: the area's mixed pattern and the component
 * chosen in it, the plant catalogue and the seed mixtures, and the bed's suggestions from them,
 * with one state for every read and one Retry that reads each again.
 * See docs/suggestions.md, "What is calculated and what is saved".
 */

import { useState } from 'react';

import type { SuggestionResult } from '@/domain/advice/suggestionEngine';
import type { ReferenceTablesWithCrops } from '@/domain/catalogue/referenceTables';
import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import type { AreaPlan, PlanArea } from '@/domain/layout/areaPlan';
import { mixedPattern } from '@/domain/layout/areaPlan';
import type { Bed } from '@/domain/layout/bed';
import type { MixedPattern } from '@/domain/layout/rowPattern';
import type { DataError } from '@/shared/errors/dataError';

import { useBedSuggestions } from './useBedSuggestions';
import { useIdeaCatalogues } from './useIdeaCatalogues';

/** The area the ideas are for, in its bed and plan, in the season of a day, in the garden. */
export type CropIdeasScope = {
  readonly bed: Bed;
  readonly plan: AreaPlan;
  readonly area: PlanArea;
  readonly date: string;
  readonly location: GardenDocument['location'];
  readonly gardenId: string;
};

/** The ideas, the choice of component they are for, and the state of the reads behind them. */
export type CropIdeas = {
  /** The area's pattern when it mixes crops: the ideas are for one of its components. */
  readonly pattern: MixedPattern | undefined;
  readonly componentId: string | undefined;
  readonly selectComponent: (id: string) => void;
  readonly result: SuggestionResult | null;
  readonly references: ReferenceTablesWithCrops | null;
  readonly status: {
    readonly loading: boolean;
    /** The catalogue or the mixtures could not be read, as the catalogue words it. */
    readonly catalogueError: DataError | null;
    readonly referenceError: boolean;
    readonly historyError: boolean;
  };
  readonly retry: () => void;
};

export function useCropIdeas({ bed, plan, area, date, location, gardenId }: CropIdeasScope): CropIdeas {
  const [componentId, setComponentId] = useState<string>();
  const catalogues = useIdeaCatalogues();
  const pattern = mixedPattern(area);
  const component = pattern?.components.find((entry) => entry.id === componentId) ?? pattern?.components[0];
  const advice = useBedSuggestions(
    { gardenId, enabled: !!gardenId, shown: true, location, initialDate: date },
    {
      bed,
      plan,
      selectedId: area.id,
      componentId: component?.id,
      catalogue: catalogues.catalogue,
      mixtures: catalogues.mixtures,
    },
  );
  return {
    pattern,
    componentId: component?.id,
    selectComponent: (id) => setComponentId(id),
    result: advice.result,
    references: advice.references,
    status: {
      loading: advice.loading || (!catalogues.catalogue && !catalogues.error),
      catalogueError: catalogues.error,
      referenceError: advice.referenceError,
      historyError: advice.historyError,
    },
    retry: () => {
      catalogues.retry();
      advice.retry();
    },
  };
}
