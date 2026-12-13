import { companionAdvice } from '../catalogue/catalogue';
import type { Catalogue } from '../catalogue/catalogue';
import type { BedPlantingPlan, PlantingAdvice } from './plantingPlan';
import { patternComponents } from './rowPattern';

export function planAdvice(plan: BedPlantingPlan, catalogue: Catalogue): PlantingAdvice[] {
  const advice: PlantingAdvice[] = [];
  if (plan.areas.some((area) => area.pattern && area.pattern.kind !== 'single')) {
    const entries = plan.areas
      .flatMap((area) =>
        (area.pattern ? patternComponents(area.pattern) : [{ plant: area.plant }]).map((entry) => ({
          area,
          plant: entry.plant,
        })),
      )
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
            .slice(0, 4000),
        });
      }
    return advice;
  }
  for (let i = 0; i < plan.areas.length; i++)
    for (let j = i + 1; j < plan.areas.length; j++) {
      const first = plan.areas[i],
        second = plan.areas[j];
      const result = companionAdvice(first.plant, second.plant, catalogue.rules);
      advice.push({
        firstAreaId: first.id,
        secondAreaId: second.id,
        relationship: result.relationship,
        notes: result.rules
          .map((rule) => rule.notes)
          .filter(Boolean)
          .join('\n')
          .slice(0, 4000),
      });
    }
  return advice;
}
