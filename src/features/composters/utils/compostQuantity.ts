/* Writes a compost quantity in litres, followed by its weight in kilograms at the reference weight of compost. */

import { compostWeightReference } from '@/domain/layout/composter';
import { LITRES_PER_M2_PER_CM } from '@/shared/units/volume';

const KILOGRAMS_PER_LITRE =
  compostWeightReference.kilogramsPerSquareMetre / (compostWeightReference.depthCm * LITRES_PER_M2_PER_CM);

export function createCompostQuantityFormatter(locale: string): (litres: number) => string {
  const litresFormat = new Intl.NumberFormat(locale, { style: 'unit', unit: 'liter', maximumFractionDigits: 0 });
  const kgFormat = new Intl.NumberFormat(locale, { style: 'unit', unit: 'kilogram', maximumFractionDigits: 0 });
  return (litres: number) => `${litresFormat.format(litres)} (${kgFormat.format(litres * KILOGRAMS_PER_LITRE)})`;
}
