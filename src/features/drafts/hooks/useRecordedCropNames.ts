/* Names the crops recorded on a piece of ground, for the draft history. */

import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import type { GroundSummary } from '@/features/drafts/hooks/draftHistory';

export function useRecordedCropNames(): (ground: GroundSummary) => string {
  const display = useCatalogueText();
  return ({ current }: GroundSummary) => current.map(({ crop: plant }) => display.plant(plant)).join(', ');
}
