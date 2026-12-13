import { areaPlanFromBed } from '../area-editor/areaPlan';
import type { PatternRowArea } from '../area-editor/areaPlanV6';
import type { GardenDocument } from '../gardens/gardenDocument';
import { previewAreaPlanV6 } from '../planting/patternGeometry';
import type { PatternPoint } from '../planting/patternGeometry';
import { plantSelectionKey } from '../planting/plantingPlan';
import { validPlantPositionId } from '../planting/rowPattern';
import type { SeedbedPlanLine } from '../seedbed/recordedSeedbed';

export type TransplantSource = 'seedbed' | 'external';
export type TransplantBatch = {
  cropKey: string;
  source: TransplantSource;
  positions: string[];
  seedbedCount?: number;
  sowingBatchId?: string;
};
export type TransplantScope = { bedId?: string; areaId?: string };
export type TransplantArea = { area: PatternRowArea; points: PatternPoint[] };

export function isTransplantBatch(value: unknown): value is TransplantBatch {
  if (!value || typeof value !== 'object') return false;
  const batch = value as TransplantBatch;
  return (
    typeof batch.cropKey === 'string' &&
    (batch.source === 'seedbed' || batch.source === 'external') &&
    Array.isArray(batch.positions) &&
    batch.positions.length <= 20000 &&
    batch.positions.every(validPlantPositionId) &&
    new Set(batch.positions).size === batch.positions.length &&
    (batch.sowingBatchId === undefined || typeof batch.sowingBatchId === 'string') &&
    (batch.seedbedCount === undefined ||
      (Number.isSafeInteger(batch.seedbedCount) &&
        batch.seedbedCount >= 0 &&
        batch.seedbedCount <= batch.positions.length))
  );
}

export function homeGrownCount(batch: TransplantBatch) {
  return batch.seedbedCount ?? (batch.source === 'seedbed' ? batch.positions.length : 0);
}

export function transplantSourceCounts(
  batch: TransplantBatch,
  total = batch.positions.length,
  actualHomeGrown?: number,
) {
  const home = actualHomeGrown ?? Math.min(total, homeGrownCount(batch));
  return { home, purchased: total - home };
}

export function transplantArea(garden: GardenDocument, { bedId, areaId }: TransplantScope): TransplantArea | undefined {
  const bed = garden.beds.find((bed) => bed.id === bedId);
  if (!bed || !areaId) return;
  try {
    const saved = (bed.areaPlan ?? areaPlanFromBed(bed)).areas.find((area) => area.id === areaId);
    if (!saved || saved.kind !== 'rows') return;
    let area: PatternRowArea;
    if ('pattern' in saved) area = saved;
    else {
      const { plant, plantSpacingCm, ...row } = saved;
      area = {
        ...row,
        rowDirection: row.rowDirection ?? 'length',
        rowCount: row.rowCount ?? null,
        pattern: { kind: 'single', plant, plantSpacingCm },
      };
    }
    const { pendingTransplantCropKeys: _pending, occupiedPlantPositions: _occupied, ...template } = area;
    const preview = previewAreaPlanV6({ version: 6, respectAreaSpacing: false, areas: [template] }, bed);
    if (!preview.error) return { area, points: preview.points };
  } catch {
    // Older overlapping planting and mulch plans cannot be projected as row areas.
  }
}

export function positionsForCrop(points: PatternPoint[], cropKey: string) {
  return points.filter((point) => plantSelectionKey(point.plant) === cropKey).map((point) => point.positionId);
}

export function plantedPositions(target: TransplantArea, current?: TransplantArea) {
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

export function transplantBatchLines(lines: SeedbedPlanLine[] | undefined, batch: TransplantBatch) {
  return lines
    ?.filter((line) => plantSelectionKey(line.plant) === batch.cropKey)
    .map((line) => ({
      ...line,
      planned: batch.positions.length,
      sources: line.sources.map((source) => ({ ...source, count: batch.positions.length })),
    }));
}
