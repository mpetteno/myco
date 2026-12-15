/*
 * The ground an amendment covers and how much of it goes there. A dose is a fixed amount or an
 * amount per m². See docs/activities.md, "Preparation, maintenance and harvest".
 */

import type { ProductUnit } from '@/domain/catalogue/productCatalogue';
import { CM2_PER_M2 } from '@/shared/units/area';

import type { BedBounds } from './bed';

export type Dose = { readonly amount: number; readonly unit: ProductUnit; readonly basis: 'fixed' | 'area' };

/** A bed, or one of its areas, in garden coordinates. */
export function absoluteFootprint(bed: BedBounds, area?: BedBounds): BedBounds {
  return area
    ? { xCm: bed.xCm + area.xCm, yCm: bed.yCm + area.yCm, widthCm: area.widthCm, lengthCm: area.lengthCm }
    : { xCm: bed.xCm, yCm: bed.yCm, widthCm: bed.widthCm, lengthCm: bed.lengthCm };
}

export function doseTotal(dose: Dose, bounds: BedBounds): number {
  return dose.basis === 'fixed' ? dose.amount : (dose.amount * bounds.widthCm * bounds.lengthCm) / CM2_PER_M2;
}
