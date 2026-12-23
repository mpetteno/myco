/*
 * What the advice of the bed editor reads and does: the suggestions, where the garden is, the
 * pattern crop advised, the selected area and the plan's areas, and what a suggestion changes.
 * The bed editor builds it, so advice imports nothing of the editor (move M5,
 * docs/follow-ups.md).
 */

import type { PlantingSuggestion } from '@/domain/advice/suggestionCandidates';
import type { GardenLocation } from '@/domain/gardens/gardenLocation';
import type { PlanArea } from '@/domain/layout/areaPlan';
import type { BedSuggestionState } from '@/features/advice/hooks/useBedSuggestions';

/** The bed editor's advice: what the Advice tab shows of a bed and its areas, and what it can do. */
export type BedAdvice = {
  readonly suggestions: BedSuggestionState;
  readonly location: GardenLocation | undefined;
  /** The crop of a mixed row pattern the advice is for. */
  readonly componentId: string | null;
  readonly selectComponent: (componentId: string) => void;
  readonly selected: PlanArea | undefined;
  readonly areas: readonly PlanArea[];
  /** True while the editor leaves the bed or loads its catalogues: nothing can be applied. */
  readonly busy: boolean;
  /**
   * A catalogue could not be read: the editor says so, and its Retry references reads the
   * suggestions' references again too, so the suggestions do not say theirs over it.
   */
  readonly catalogueFailed: boolean;
  /** Applies a suggestion to the selected area, for the advised pattern crop. */
  readonly apply: (suggestion: PlantingSuggestion) => void;
  readonly applyToArea: (suggestion: PlantingSuggestion, areaId: string, componentId: string | null) => void;
  readonly addArea: () => void;
};
