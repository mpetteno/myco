import { findFreePosition } from '@/features/beds/bed';
import type { BedBounds } from '@/features/beds/bed';
import type { GardenDimensions } from '@/features/garden/garden';

export function freeArea(size: GardenDimensions, areas: BedBounds[]): BedBounds | null {
  const widths = [
    ...new Set([size.widthCm, Math.max(5, Math.floor(size.widthCm / 10) * 5), Math.min(100, size.widthCm), 5]),
  ].sort((a, b) => b - a);
  const lengths = [
    ...new Set([size.lengthCm, Math.max(5, Math.floor(size.lengthCm / 10) * 5), Math.min(100, size.lengthCm), 5]),
  ].sort((a, b) => b - a);
  for (const widthCm of widths)
    for (const lengthCm of lengths) {
      const position = findFreePosition({ widthCm, lengthCm }, size, areas);
      if (position) return { ...position, widthCm, lengthCm };
    }
  return null;
}
