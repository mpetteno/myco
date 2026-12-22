/*
 * Companion advice for a bed plan: each pair of different crops in its row areas, judged by
 * the catalogue's companion rules. Broadcast sowings take no part.
 * See docs/catalogues.md, "Using the catalogue".
 */

import { companionAdvice } from '@/domain/catalogue/catalogue';
import type { PlantCatalogue, CompanionVerdict } from '@/domain/catalogue/catalogue';
import { rowAreas } from '@/domain/layout/areaPlan';
import type { AreaPlan } from '@/domain/layout/areaPlan';
import type { CropSnapshot } from '@/domain/layout/cropSnapshot';
import { patternComponents } from '@/domain/layout/rowPattern';

// The notes of every rule that applies to a pair of crops, joined, are cut at this length.
const MAX_ADVICE_NOTES_LENGTH = 4000;

/** Two different crops of one plan, by their areas, and what the catalogue says of them together. */
export type CompanionPair = {
  readonly firstAreaId: string;
  readonly secondAreaId: string;
  readonly relationship: CompanionVerdict;
  readonly notes: string;
  readonly firstCrop?: CropSnapshot;
  readonly secondCrop?: CropSnapshot;
};

type AreaCrop = { readonly area: { readonly id: string }; readonly crop: CropSnapshot };

/** Each pair of different crops once per pair of areas, naming both crops. Two areas of one crop are not a pair. */
export function areaCompanionAdvice(plan: AreaPlan, catalogue: PlantCatalogue): CompanionPair[] {
  const entries: AreaCrop[] = rowAreas(plan)
    .flatMap((area) => patternComponents(area.pattern).map((entry) => ({ area, crop: entry.crop })))
    .filter((entry) => entry.crop.id);
  const advice: CompanionPair[] = [];
  const seen = new Set<string>();
  for (const [first, second] of pairs(entries)) {
    if (first.crop.id === second.crop.id && first.crop.cultivarId === second.crop.cultivarId) continue;
    const key = JSON.stringify([
      first.area.id,
      second.area.id,
      first.crop.id,
      first.crop.cultivarId,
      second.crop.id,
      second.crop.cultivarId,
    ]);
    if (seen.has(key)) continue;
    seen.add(key);
    const result = companionAdvice(first.crop, second.crop, catalogue.rules);
    advice.push({
      firstAreaId: first.area.id,
      secondAreaId: second.area.id,
      firstCrop: first.crop,
      secondCrop: second.crop,
      relationship: result.relationship,
      notes: adviceNotes(result.rules),
    });
  }
  return advice;
}

// Every pair of items, each item before those after it.
function pairs<Item>(items: readonly Item[]): [Item, Item][] {
  return items.flatMap((first, index) => items.slice(index + 1).map((second): [Item, Item] => [first, second]));
}

function adviceNotes(rules: readonly { readonly notes: string | null }[]): string {
  return rules
    .map((rule) => rule.notes)
    .filter(Boolean)
    .join('\n')
    .slice(0, MAX_ADVICE_NOTES_LENGTH);
}
