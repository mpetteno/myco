/*
 * A transplant batch: the positions of one crop in a row area that are planted together, and how
 * many of the plants come from the seedbed, the rest being bought. Positions carry the ids of
 * the area's full pattern, and those already planted are known only while the recorded area has
 * the draft's size and points. A draft plants only the positions it has a plant at: the places
 * it leaves empty stay so. See docs/activities.md, "Schedule a draft".
 */

import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import { AREA_PLAN_FORMAT } from '@/domain/layout/areaPlan';
import type { AreaScope, PatternRowArea } from '@/domain/layout/areaPlan';
import { cropSelectionKey } from '@/domain/layout/cropSnapshot';
import { previewPlan } from '@/domain/layout/planPreview';
import type { PatternPoint } from '@/domain/layout/planPreviewRows';
import type { SeedbedLine } from '@/domain/seedbed/recordedSeedbed';
import { isObject } from '@/shared/types/isObject';
import { isOneOf } from '@/shared/types/isOneOf';

const transplantSources = ['seedbed', 'external'] as const;
export type TransplantSource = (typeof transplantSources)[number];

export type TransplantBatch = {
  readonly cropKey: string;
  readonly source: TransplantSource;
  readonly positions: readonly string[];
  /** Seedlings from the seedbed; the rest come from elsewhere. */
  readonly seedbedCount: number;
  readonly sowingBatchId?: string;
};

export type TransplantArea = { readonly area: PatternRowArea; readonly points: readonly PatternPoint[] };

/** Whether a stored value is a transplant batch: its crop, where its seedlings come from and its positions. */
export function validTransplantBatch(value: unknown): value is TransplantBatch {
  return (
    isObject(value) &&
    typeof value.cropKey === 'string' &&
    isOneOf(transplantSources, value.source) &&
    Array.isArray(value.positions) &&
    value.positions.every((position) => typeof position === 'string') &&
    typeof value.seedbedCount === 'number' &&
    (value.sowingBatchId === undefined || typeof value.sowingBatchId === 'string')
  );
}

export function transplantSourceCounts(
  batch: TransplantBatch,
  total = batch.positions.length,
  actualHomeGrown?: number,
): { home: number; purchased: number } {
  const home = actualHomeGrown ?? Math.min(total, batch.seedbedCount);
  return { home, purchased: total - home };
}

/** A row area with every position of its pattern, planted or not. Undefined when its plan cannot be laid out. */
export function transplantArea(garden: GardenDocument, { bedId, areaId }: AreaScope): TransplantArea | undefined {
  const bed = garden.beds.find((bed) => bed.id === bedId);
  if (!bed || !areaId) return;
  const saved = bed.areaPlan?.areas.find((area) => area.id === areaId);
  if (!saved || saved.kind !== 'rows') return;
  const preview = previewPlan({ version: AREA_PLAN_FORMAT, respectAreaSpacing: false, areas: [saved] }, bed, {
    planned: true,
  });
  return preview.error ? undefined : { area: saved, points: preview.points };
}

/**
 * The positions of one crop that the plan of an area has a plant at: all those of its rows, but the
 * places a draft leaves empty and the plants it takes out.
 */
export function cropPositions({ area, points }: TransplantArea, cropKey: string): string[] {
  const planned = area.occupiedPlantPositions && new Set(area.occupiedPlantPositions);
  const removed = new Set(area.removedPlantPositions);
  return points
    .filter((point) => cropSelectionKey(point.crop) === cropKey)
    .map((point) => point.positionId)
    .filter((position) => (planned?.has(position) ?? true) && !removed.has(position));
}

export function plantedPositions(target: TransplantArea, current?: TransplantArea): readonly string[] {
  if (
    !current ||
    current.area.widthCm !== target.area.widthCm ||
    current.area.lengthCm !== target.area.lengthCm ||
    target.points.length !== current.points.length
  )
    return [];
  const targetPoints = new Map(target.points.map((point) => [point.positionId, point]));
  const matches = current.points.every((point) => {
    const other = targetPoints.get(point.positionId);
    return (
      other &&
      cropSelectionKey(other.crop) === cropSelectionKey(point.crop) &&
      other.xCm - target.area.xCm === point.xCm - current.area.xCm &&
      other.yCm - target.area.yCm === point.yCm - current.area.yCm
    );
  });
  if (!matches) return [];
  return current.area.occupiedPlantPositions ?? current.points.map((point) => point.positionId);
}

export function transplantBatchLines(
  lines: readonly SeedbedLine[] | undefined,
  batch: TransplantBatch,
): SeedbedLine[] | undefined {
  return lines
    ?.filter((line) => cropSelectionKey(line.crop) === batch.cropKey)
    .map((line) => ({
      ...line,
      planned: batch.positions.length,
      sources: line.sources.map((source) => ({ ...source, count: batch.positions.length })),
    }));
}
