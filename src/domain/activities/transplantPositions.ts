/*
 * A transplant batch: the positions of one crop in a row area that are planted together, and how
 * many of the plants come from the seedbed, the rest being bought. Positions carry the ids of
 * the area's full pattern, and those already planted are known only while the recorded area has
 * the draft's size and points. See docs/activities.md, "Schedule a draft".
 */

import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import { AREA_PLAN_FORMAT } from '@/domain/layout/areaPlan';
import type { PatternRowArea } from '@/domain/layout/areaPlan';
import { previewAreaPlan } from '@/domain/layout/patternGeometry';
import type { PatternPoint } from '@/domain/layout/patternGeometry';
import { MAX_PREVIEW_PLANTS, plantSelectionKey } from '@/domain/layout/plantingPlan';
import { validPlantPositionId } from '@/domain/layout/rowPattern';
import type { SeedbedPlanLine } from '@/domain/seedbed/recordedSeedbed';

export type TransplantSource = 'seedbed' | 'external';

export type TransplantBatch = {
  readonly cropKey: string;
  readonly source: TransplantSource;
  readonly positions: readonly string[];
  readonly seedbedCount?: number;
  readonly sowingBatchId?: string;
};

export type TransplantScope = { readonly bedId?: string; readonly areaId?: string };
export type TransplantArea = { readonly area: PatternRowArea; readonly points: readonly PatternPoint[] };

export function isTransplantBatch(value: unknown): value is TransplantBatch {
  if (!value || typeof value !== 'object') return false;
  const batch = value as TransplantBatch;
  return (
    typeof batch.cropKey === 'string' &&
    (batch.source === 'seedbed' || batch.source === 'external') &&
    Array.isArray(batch.positions) &&
    batch.positions.length <= MAX_PREVIEW_PLANTS &&
    batch.positions.every(validPlantPositionId) &&
    new Set(batch.positions).size === batch.positions.length &&
    (batch.sowingBatchId === undefined || typeof batch.sowingBatchId === 'string') &&
    (batch.seedbedCount === undefined ||
      (Number.isSafeInteger(batch.seedbedCount) &&
        batch.seedbedCount >= 0 &&
        batch.seedbedCount <= batch.positions.length))
  );
}

/** Plants from the seedbed: the stated count, else all of a seedbed batch and none of a bought one. */
export function homeGrownCount(batch: TransplantBatch): number {
  return batch.seedbedCount ?? (batch.source === 'seedbed' ? batch.positions.length : 0);
}

export function transplantSourceCounts(
  batch: TransplantBatch,
  total = batch.positions.length,
  actualHomeGrown?: number,
): { home: number; purchased: number } {
  const home = actualHomeGrown ?? Math.min(total, homeGrownCount(batch));
  return { home, purchased: total - home };
}

/** A row area with every position of its pattern, planted or not. Undefined when its plan cannot be laid out. */
export function transplantArea(garden: GardenDocument, { bedId, areaId }: TransplantScope): TransplantArea | undefined {
  const bed = garden.beds.find((bed) => bed.id === bedId);
  if (!bed || !areaId) return;
  const saved = bed.areaPlan?.areas.find((area) => area.id === areaId);
  if (!saved || saved.kind !== 'rows') return;
  const { pendingTransplantCropKeys: _pending, occupiedPlantPositions: _occupied, ...template } = saved;
  const preview = previewAreaPlan({ version: AREA_PLAN_FORMAT, respectAreaSpacing: false, areas: [template] }, bed);
  if (!preview.error) return { area: saved, points: preview.points };
}

export function positionsForCrop(points: readonly PatternPoint[], cropKey: string): string[] {
  return points.filter((point) => plantSelectionKey(point.plant) === cropKey).map((point) => point.positionId);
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
      plantSelectionKey(other.plant) === plantSelectionKey(point.plant) &&
      other.xCm - target.area.xCm === point.xCm - current.area.xCm &&
      other.yCm - target.area.yCm === point.yCm - current.area.yCm
    );
  });
  if (!matches) return [];
  return (
    current.area.occupiedPlantPositions ??
    current.points
      .filter((point) => !current.area.pendingTransplantCropKeys?.includes(plantSelectionKey(point.plant)))
      .map((point) => point.positionId)
  );
}

export function defaultTransplantSource(
  garden: GardenDocument,
  scope: TransplantScope,
  cropKey: string,
): TransplantSource {
  const link = garden.seedbed?.links.find(
    (link) => link.bedId === scope.bedId && link.areaId === scope.areaId && link.cropKey === cropKey,
  );
  return link && !link.transplantOnly ? 'seedbed' : 'external';
}

export function transplantBatchLines(
  lines: readonly SeedbedPlanLine[] | undefined,
  batch: TransplantBatch,
): SeedbedPlanLine[] | undefined {
  return lines
    ?.filter((line) => plantSelectionKey(line.plant) === batch.cropKey)
    .map((line) => ({
      ...line,
      planned: batch.positions.length,
      sources: line.sources.map((source) => ({ ...source, count: batch.positions.length })),
    }));
}
