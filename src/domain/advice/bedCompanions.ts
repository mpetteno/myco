/*
 * How the crops of a bed stand together: each pair of different crops in its row areas, judged
 * once by the catalogue's companion rules, however many areas hold them. The areas need not be
 * neighbours. Broadcast sowings take no part. See docs/catalogues.md, "Using the catalogue".
 */

import { companionAdvice, explainsPair } from '@/domain/catalogue/catalogue';
import type { CompanionRule, PlantCatalogue } from '@/domain/catalogue/catalogue';
import { rowAreas } from '@/domain/layout/areaPlan';
import type { AreaPlan } from '@/domain/layout/areaPlan';
import { cropSelectionKey } from '@/domain/layout/cropSnapshot';
import type { CropIdentity, CropSnapshot } from '@/domain/layout/cropSnapshot';
import { patternComponents } from '@/domain/layout/rowPattern';

/** Two crops of one bed, what the catalogue says of them together, and the rules whose notes explain it. */
export type CompanionPair = {
  /** A crop goes without its cultivar unless a rule is about that cultivar. */
  readonly crops: readonly [CropIdentity, CropIdentity];
  readonly relationship: CompanionRule['relationship'];
  readonly explained: readonly CompanionRule[];
};

/** The pairs the catalogue has a rule for, and whether there are others. */
export type BedCompanions = { readonly pairs: readonly CompanionPair[]; readonly unknown: boolean };

export function bedCompanions(plan: AreaPlan, catalogue: Pick<PlantCatalogue, 'rules'>): BedCompanions {
  const found = new Map<string, CompanionPair>();
  let unknown = false;
  for (const [first, second] of pairs(plantedCrops(plan))) {
    const { relationship, rules } = companionAdvice(first, second, catalogue.rules);
    const crops = [judgedCrop(first, rules), judgedCrop(second, rules)] as const;
    const keys = crops.map(cropSelectionKey);
    // Two cultivars of a crop are a pair only for a rule about one of them.
    if (keys[0] === keys[1]) continue;
    if (relationship === 'unknown') {
      unknown = true;
      continue;
    }
    const key = keys.sort().join(' ');
    const names = [first.name, second.name];
    if (!found.has(key))
      found.set(key, { crops, relationship, explained: rules.filter((rule) => explainsPair(rule.notes, names)) });
  }
  return { pairs: [...found.values()], unknown };
}

// Every crop choice of the row areas, each once, in the order of the areas.
function plantedCrops(plan: AreaPlan): CropSnapshot[] {
  const crops = rowAreas(plan)
    .flatMap((area) => patternComponents(area.pattern).map((entry) => entry.crop))
    .filter((crop) => crop.id);
  return [...new Map(crops.map((crop) => [cropSelectionKey(crop), crop])).values()];
}

// The crop as the rules judged it: with its cultivar only when one of them names it.
function judgedCrop(crop: CropSnapshot, rules: readonly CompanionRule[]): CropIdentity {
  const { id, name, typeVersion, cultivarId, cultivarName, cultivarVersion } = crop;
  const named = rules.some((rule) =>
    [rule.first, rule.second].some((target) => target.kind === 'cultivar' && target.id === cultivarId),
  );
  return named ? { id, name, typeVersion, cultivarId, cultivarName, cultivarVersion } : { id, name, typeVersion };
}

// Every pair of items, each item before those after it.
function pairs<Item>(items: readonly Item[]): [Item, Item][] {
  return items.flatMap((first, index) => items.slice(index + 1).map((second): [Item, Item] => [first, second]));
}
