/*
 * Companion advice for a bed plan: each pair of crops in its row areas, judged by the
 * catalogue's companion rules. Broadcast sowings take no part.
 * See docs/catalogues.md, "Using the catalogue".
 */

import { companionAdvice } from '@/domain/catalogue/catalogue';
import type { Catalogue } from '@/domain/catalogue/catalogue';
import { rowAreas } from '@/domain/layout/areaPlan';
import type { BedAreaPlan } from '@/domain/layout/areaPlan';
import type { PlantingAdvice } from '@/domain/layout/plantingPlan';
import { patternComponents } from '@/domain/layout/rowPattern';

// The notes of every rule that applies to a pair of crops, joined, are cut at this length.
const MAX_ADVICE_NOTES_LENGTH = 4000;

export function planAdvice(plan: BedAreaPlan, catalogue: Catalogue): PlantingAdvice[] {
  const advice: PlantingAdvice[] = [];
  const rows = rowAreas(plan);
  if (rows.some((area) => area.pattern.kind !== 'single')) {
    const entries = rows
      .flatMap((area) => patternComponents(area.pattern).map((entry) => ({ area, plant: entry.plant })))
      .filter((entry) => entry.plant.id);
    const seen = new Set<string>();
    for (let i = 0; i < entries.length; i++)
      for (let j = i + 1; j < entries.length; j++) {
        const first = entries[i],
          second = entries[j];
        if (first.plant.id === second.plant.id && first.plant.cultivarId === second.plant.cultivarId) continue;
        const key = JSON.stringify([
          first.area.id,
          second.area.id,
          first.plant.id,
          first.plant.cultivarId,
          second.plant.id,
          second.plant.cultivarId,
        ]);
        if (seen.has(key)) continue;
        seen.add(key);
        const result = companionAdvice(first.plant, second.plant, catalogue.rules);
        advice.push({
          firstAreaId: first.area.id,
          secondAreaId: second.area.id,
          firstPlant: first.plant,
          secondPlant: second.plant,
          relationship: result.relationship,
          notes: result.rules
            .map((rule) => rule.notes)
            .filter(Boolean)
            .join('\n')
            .slice(0, MAX_ADVICE_NOTES_LENGTH),
        });
      }
    return advice;
  }
  // Every row holds one crop here.
  const crops = rows.map((area) => ({ id: area.id, plant: patternComponents(area.pattern)[0].plant }));
  for (let i = 0; i < crops.length; i++)
    for (let j = i + 1; j < crops.length; j++) {
      const first = crops[i],
        second = crops[j];
      const result = companionAdvice(first.plant, second.plant, catalogue.rules);
      advice.push({
        firstAreaId: first.id,
        secondAreaId: second.id,
        relationship: result.relationship,
        notes: result.rules
          .map((rule) => rule.notes)
          .filter(Boolean)
          .join('\n')
          .slice(0, MAX_ADVICE_NOTES_LENGTH),
      });
    }
  return advice;
}
