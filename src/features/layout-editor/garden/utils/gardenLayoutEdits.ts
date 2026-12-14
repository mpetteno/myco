/*
 * The bed lists a move, resize or new bed plan makes, worked out from the latest garden
 * document. A bed the change may not reach keeps its place, size and plan.
 */

import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import type { Bed, BedBounds, BedPlans, LayoutFootprint } from '@/domain/layout/bed';
import { getBedMovePosition } from '@/domain/layout/bedMovement';
import type { BedPosition } from '@/domain/layout/bedMovement';
import { canResizeBed } from '@/domain/layout/bedResize';
import { composterBounds } from '@/domain/layout/composter';
import { resizeBedContents } from '@/domain/layout/resizeBedContents';

/** The beds and composters a bed may not overlap. */
export function obstacles({ beds, composters }: GardenDocument): LayoutFootprint[] {
  return [...beds, ...(composters ?? []).map(composterBounds)];
}

/** The beds with one moved as close to the proposed position as it may go. */
export function movedBeds(document: GardenDocument, bedId: string, proposed: BedPosition): Bed[] {
  const { dimensions, beds } = document;
  const occupied = obstacles(document);
  return beds.map((bed) => {
    if (bed.id !== bedId) return bed;
    const position = getBedMovePosition(bed, proposed, dimensions, occupied);
    return { ...bed, ...(position ?? { xCm: bed.xCm, yCm: bed.yCm }) };
  });
}

/** The beds with one resized to the bounds, or left as it was if its contents or neighbours forbid it. */
export function resizedBeds(document: GardenDocument, bedId: string, bounds: BedBounds): Bed[] {
  const { dimensions, beds } = document;
  const occupied = obstacles(document);
  return beds.map((bed) => {
    if (bed.id !== bedId) return bed;
    const resized = resizeBedContents(bed, {
      xCm: bounds.xCm,
      yCm: bounds.yCm,
      widthCm: bounds.widthCm,
      lengthCm: bounds.lengthCm,
    });
    return !resized.error && canResizeBed(resized.bed, dimensions, occupied) ? resized.bed : bed;
  });
}

/** The beds with one's area plan replaced, or removed when the plans carry none. */
export function plannedBeds(beds: readonly Bed[], bedId: string, plans: BedPlans): Bed[] {
  return beds.map((item) => {
    if (item.id !== bedId) return item;
    const { areaPlan: previousAreas, ...details } = item;
    return plans.areaPlan ? { ...details, areaPlan: plans.areaPlan } : details;
  });
}
