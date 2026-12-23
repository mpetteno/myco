/* The guidance fields crop advice shows, in four groups, and which of them hold a value. */

import { referenceSections, seedbedGrowingDayKeys } from '@/domain/catalogue/referenceTables';

export const careFields = new Map(referenceSections.plant_guidance.fields.map((field) => [field.key, field.label]));

export const careGroups = [
  { title: 'planning.careGrowingConditions', keys: ['sun_requirement', 'tolerates_shade'] },
  {
    title: 'planning.careWatering',
    keys: ['reduce_water_before_harvest', 'stop_water_before_harvest', 'watering_notes'],
  },
  { title: 'planning.careFeeding', keys: ['organic_feed_level', 'feed_in_planting_hole', 'monthly_feed'] },
  { title: 'planning.carePlantingHarvest', keys: [...seedbedGrowingDayKeys, 'rotation_years'] },
] as const;

export function hasCareValue(value: unknown): boolean {
  return typeof value === 'string' ? value.trim().length > 0 : value != null;
}
