/*
 * Resizing a row area whose plants are locked: its edges move and its plants stay where they
 * stand in the bed. Plants are placed from the area's clearances, so each edge that moves takes
 * its clearance along, and the rows are laid out over the same ground. An edge stops at the
 * outer plants. See docs/planting.md, "Locking the plants of an area".
 */

import { sameData } from '@/shared/types/sameData';

import { emptyAreaPlan, rowClearanceSettings } from './areaPlan';
import type { PatternRowArea } from './areaPlan';
import type { SizeCm } from './garden';
import type { RectCm } from './geometry';
import { layoutRowAreas } from './patternLayout';
import { previewPlan } from './planPreview';
import { clearanceSides, clearancesOrDefault } from './plantClearances';
import type { ClearanceSide, PlantClearances } from './plantClearances';

type Sides = Record<ClearanceSide, number>;

/**
 * `resized` with the clearances that keep the plants of `before` where they are, or null when an
 * edge would pass them. An area that only moves takes its plants along, and one with no plants
 * has none to keep.
 */
export function withPlantsInPlace(before: PatternRowArea, resized: PatternRowArea, bed: SizeCm): PatternRowArea | null {
  if (before.widthCm === resized.widthCm && before.lengthCm === resized.lengthCm) return resized;
  if (!layoutRowAreas([before]).layouts.at(0)?.plantCount) return resized;
  const kept = clearancesOrDefault(rowClearanceSettings(before));
  const moved = edgesFrom(resized, before);
  const same: Sides = {
    top: kept.top - moved.top,
    right: kept.right - moved.right,
    bottom: kept.bottom - moved.bottom,
    left: kept.left - moved.left,
  };
  if (clearanceSides.every((side) => same[side] >= 0)) return withClearances(resized, same);
  return closeToPlants(before, resized, bed);
}

// A row or a plant that stands alone is in the middle of its clearances, so an edge can come
// closer than they say: up to the plants themselves, as long as they are laid out the same.
function closeToPlants(before: PatternRowArea, resized: PatternRowArea, bed: SizeCm): PatternRowArea | null {
  const plants = places(before, bed);
  const xs = plants.map(([xCm]) => xCm),
    ys = plants.map(([, yCm]) => yCm);
  const [xCm, yCm] = [least(xs), least(ys)];
  const around = { xCm, yCm, widthCm: most(xs) - xCm, lengthCm: most(ys) - yCm };
  const close = edgesFrom(around, resized);
  if (clearanceSides.some((side) => close[side] < 0)) return null;
  const area = withClearances(resized, close);
  return sameData(places(area, bed), plants) ? area : null;
}

// How far each edge of a rectangle lies inside the same edge of another; negative outside it.
const edgesFrom = (inner: RectCm, outer: RectCm): Sides => ({
  top: inner.yCm - outer.yCm,
  left: inner.xCm - outer.xCm,
  right: outer.xCm + outer.widthCm - (inner.xCm + inner.widthCm),
  bottom: outer.yCm + outer.lengthCm - (inner.yCm + inner.lengthCm),
});

// A side whose clearance comes to be the one its crops give needs no value of its own.
function withClearances(area: PatternRowArea, sides: Sides): PatternRowArea {
  const { clearancesCm: own, ...rest } = area;
  const { defaultClearanceCm } = rowClearanceSettings(area);
  const values: PlantClearances = Object.fromEntries(
    clearanceSides
      .filter((side) => sides[side] !== defaultClearanceCm || own?.[side] === defaultClearanceCm)
      .map((side) => [side, sides[side]]),
  );
  return Object.keys(values).length ? { ...rest, clearancesCm: values } : rest;
}

// Where every plant of the area's layout stands in the bed, planted or not.
function places(area: PatternRowArea, bed: SizeCm): (readonly [number, number])[] {
  const { points } = previewPlan({ ...emptyAreaPlan(), areas: [area] }, bed, { planned: true });
  return points.map(({ xCm, yCm }) => [xCm, yCm] as const);
}

const least = (values: readonly number[]) => values.reduce((a, b) => Math.min(a, b), Infinity);
const most = (values: readonly number[]) => values.reduce((a, b) => Math.max(a, b), -Infinity);
