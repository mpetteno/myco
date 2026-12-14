/*
 * The crop of a mixed row pattern that suggestions are asked for. See docs/suggestions.md,
 * "Replacing one crop in a mixed pattern".
 */

import { useState } from 'react';

import type { PlanArea } from '@/domain/layout/areaPlan';
import type { RowPattern } from '@/domain/layout/rowPattern';

/** The crop suggestions are for, and how the person picks another. */
export type SuggestionComponent = {
  /** Null unless the selected area has rows of several crops. */
  readonly suggestionComponentId: string | null;
  readonly selectSuggestionComponent: (componentId: string) => void;
};

type MixedPattern = Exclude<RowPattern, { kind: 'single' }>;

type Target = { readonly areaId: string; readonly componentId: string };

/** The crop picked in the selected area's mixed pattern, or else its first crop. */
export function useSuggestionComponent(selected: PlanArea | undefined): SuggestionComponent {
  const [suggestionTarget, setSuggestionTarget] = useState<Target | null>(null);
  const mixedPattern = selected?.kind === 'rows' && selected.pattern.kind !== 'single' ? selected.pattern : undefined;

  return {
    suggestionComponentId: mixedPattern ? pickedComponent(mixedPattern, selected?.id, suggestionTarget) : null,
    selectSuggestionComponent: (componentId: string) => {
      if (selected && mixedPattern?.entries.some((entry) => entry.id === componentId))
        setSuggestionTarget({ areaId: selected.id, componentId });
    },
  };
}

// The crop picked for this area while the pattern still has it, or else the first crop.
function pickedComponent(pattern: MixedPattern, areaId: string | undefined, target: Target | null) {
  const componentId = target?.areaId === areaId ? target?.componentId : undefined;
  return (pattern.entries.find((entry) => entry.id === componentId) ?? pattern.entries[0]).id;
}
