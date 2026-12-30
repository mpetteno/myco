/* What the list of crop ideas needs to offer each one: how it is planted and when. */

import type { PlantingSuggestion } from '@/domain/advice/suggestionCandidates';
import type { WindowContext } from '@/features/advice/utils/ideaWindows';

export type ChoosingIdeas = {
  /** True when the ideas are for one crop of a mixed row pattern. */
  readonly mixed?: boolean;
  /** Missing where ideas are only read. */
  readonly apply?: (candidate: PlantingSuggestion) => void;
  readonly disabled?: boolean;
  readonly windows: WindowContext;
};
