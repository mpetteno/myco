/*
 * Which plants of a row area stand in the ground once a draft changes its planting. A harvest or
 * a loss leaves the area with the positions still planted, which say nothing about a crop planted
 * there afterwards: the new crop takes every position, and a crop that stays keeps its plants and
 * its gaps. See docs/areas.md, "Planting again after a harvest".
 */

import { sameData } from '@/shared/types/sameData';

import { AREA_PLAN_FORMAT } from './areaPlan';
import type { PatternRowArea, PlanArea } from './areaPlan';
import { cropSelectionKey } from './cropSnapshot';
import type { SizeCm } from './garden';
import { previewPlan } from './planPreview';
import { patternComponents } from './rowPattern';

// Two positions closer than a hundredth of a millimetre are at the same place.
const PLACE_STEPS_PER_CM = 1000;

/** A position of a row's pattern, with its crop, and its crop and place as one key. */
export type PlantPlace = { readonly positionId: string; readonly crop: string; readonly place: string };

/**
 * An area of a draft with the positions its changed planting leaves planted. `before` is the area
 * as the draft last saved it. An area with no plant left is planted anew by any change to its rows;
 * one with some left, once its crops change. While the rows cannot be laid out the positions wait.
 */
export function withStandingPlants(before: PlanArea, after: PlanArea, bed: SizeCm): PlanArea {
  if (before.kind !== 'rows' || after.kind !== 'rows') return after;
  const standing = before.occupiedPlantPositions;
  if (!standing || !after.occupiedPlantPositions) return after;
  const { occupiedPlantPositions: _positions, ...planted } = after;
  if (!standing.length) return sameData(rowsOf(before), rowsOf(after)) ? after : planted;
  if (sameData(cropsOf(before), cropsOf(after))) return after;
  const places = plantPlaces(after, bed);
  if (!places.length) return after;
  const kept = new Set(standing);
  const gaps = new Set(
    plantPlaces(before, bed)
      .filter(({ positionId }) => !kept.has(positionId))
      .map(({ place }) => place),
  );
  const occupied = places.filter(({ place }) => !gaps.has(place)).map(({ positionId }) => positionId);
  return occupied.length === places.length ? planted : { ...planted, occupiedPlantPositions: occupied };
}

/** Every position of a row area's pattern, planted or not; none while its rows cannot be laid out. */
export function plantPlaces(area: PatternRowArea, bed: SizeCm): PlantPlace[] {
  const preview = previewPlan({ version: AREA_PLAN_FORMAT, respectAreaSpacing: false, areas: [area] }, bed, {
    planned: true,
  });
  const at = (cm: number) => Math.round(cm * PLACE_STEPS_PER_CM) / PLACE_STEPS_PER_CM;
  return preview.points.map((point) => {
    const crop = cropSelectionKey(point.crop);
    return { positionId: point.positionId, crop, place: JSON.stringify([crop, at(point.xCm), at(point.yCm)]) };
  });
}

// How the rows are planted, without the place, the size and the mulch of the area.
const rowsOf = ({ pattern, rowDirection, rowCount, rowSpacingCm, maxPlants, clearancesCm }: PatternRowArea) => ({
  pattern,
  rowDirection,
  rowCount,
  rowSpacingCm,
  maxPlants: maxPlants ?? null,
  clearancesCm: clearancesCm ?? null,
});

const cropsOf = (area: PatternRowArea) =>
  patternComponents(area.pattern).map((component) => cropSelectionKey(component.crop));
