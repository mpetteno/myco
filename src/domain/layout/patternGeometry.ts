/*
 * The plants of a plan's rows: every point, row guide, crop region and spacing warning,
 * built from the row layouts of a plan that passed its checks. See docs/areas.md.
 */

import { english } from '@/shared/i18n/i18n';
import type { Translator } from '@/shared/i18n/i18n';
import type { Mutable } from '@/shared/types/mutable';

import { checkAreaPlan } from './areaPlanValidation';
import type { BedBounds } from './bed';
import { GRID_SIZE_CM } from './garden';
import type { GardenDimensions } from './garden';
import type { Band } from './patternLayout';
import type { PlantSnapshot } from './plantingPlan';
import { plantSelectionKey } from './plantingPlan';
import { inRowComponentIndex, patternComponents, plantPositionId } from './rowPattern';

// A plant stands in the middle of the grid cell it takes.
const HALF_CELL_CM = GRID_SIZE_CM / 2;

export type PatternPoint = {
  readonly xCm: number;
  readonly yCm: number;
  readonly areaId: string;
  readonly rowIndex: number;
  readonly componentId: string;
  readonly plant: PlantSnapshot;
  readonly positionId: string;
};

export type PatternGuide = {
  readonly areaId: string;
  readonly rowIndex: number;
  readonly componentId: string;
  readonly x1Cm: number;
  readonly y1Cm: number;
  readonly x2Cm: number;
  readonly y2Cm: number;
};

export type PatternWarning = {
  readonly areaId: string;
  readonly rowIndex: number;
  readonly componentIds: readonly string[];
  readonly kind: 'row-spacing' | 'plant-spacing' | 'transition-spacing';
  readonly actualCm: number;
  readonly recommendedCm: number;
};

export type PatternRegion = BedBounds & {
  readonly areaId: string;
  readonly componentId: string;
  readonly plant: PlantSnapshot;
};

export type PatternPreview = {
  readonly points: readonly PatternPoint[];
  readonly rowGuides: readonly PatternGuide[];
  readonly regions: readonly PatternRegion[];
  readonly warnings: readonly PatternWarning[];
  readonly counts: readonly {
    readonly areaId: string;
    readonly plants: number;
    readonly rows: number;
    readonly components: readonly {
      readonly componentId: string;
      readonly plant: PlantSnapshot;
      readonly plants: number;
    }[];
  }[];
  readonly error: string | null;
};

/** Draws the rows of a plan. A plan that cannot be saved has no plants, only the reason. */
export function previewAreaPlan(value: unknown, bed: GardenDimensions, t: Translator = english): PatternPreview {
  const checked = checkAreaPlan(value, bed, t);
  const result: Mutable<PatternPreview> = {
    points: [],
    rowGuides: [],
    regions: [],
    warnings: [],
    counts: [],
    error: checked.error,
  };
  if (checked.error !== null) return result;
  const { rows: areas, layouts } = checked;
  for (const [index, area] of areas.entries()) {
    const item = layouts[index],
      entries = patternComponents(area.pattern);
    const componentIndices = new Map(entries.map(({ id }, index) => [id, index]));
    const count = {
      areaId: area.id,
      plants: 0,
      rows: item.rows,
      components: entries.map((entry) => ({ componentId: entry.id, plant: entry.plant, plants: 0 })),
    };
    result.counts.push(count);
    const coords = (along: number, across: number) =>
      item.alongWidth ? { xCm: along, yCm: across } : { xCm: across, yCm: along };
    const region = (b: Band, acrossStart: number, acrossEnd: number) => {
      const origin = coords(b.intervalStart, acrossStart);
      result.regions.push({
        ...origin,
        widthCm: item.alongWidth ? b.intervalEnd - b.intervalStart : acrossEnd - acrossStart,
        lengthCm: item.alongWidth ? acrossEnd - acrossStart : b.intervalEnd - b.intervalStart,
        areaId: area.id,
        componentId: b.entry.id,
        plant: b.entry.plant,
      });
    };
    const warn = (
      kind: PatternWarning['kind'],
      actualCm: number,
      references: readonly (number | null)[],
      rowIndex: number,
      ids: readonly string[],
    ) => {
      // A missing member makes the pair's recommendation unknown.
      if (references.some((reference) => reference === null)) return;
      const recommendedCm = Math.max(...(references as readonly number[]));
      if (actualCm < recommendedCm)
        result.warnings.push({ areaId: area.id, rowIndex, componentIds: ids, kind, actualCm, recommendedCm });
    };
    if (area.pattern.kind === 'in-row' && item.inRowBand) {
      const b = item.inRowBand,
        sequence = area.pattern.sequence;
      for (let rowIndex = 0; rowIndex < item.rows; rowIndex++) {
        const across = item.rowPosition(rowIndex);
        const acrossStart = rowIndex
          ? (item.rowPosition(rowIndex - 1) + across) / 2
          : item.alongWidth
            ? area.yCm
            : area.xCm;
        const acrossEnd =
          rowIndex + 1 < item.rows
            ? (across + item.rowPosition(rowIndex + 1)) / 2
            : item.alongWidth
              ? area.yCm + area.lengthCm
              : area.xCm + area.widthCm;
        for (let column = 0; column < b.count; column++) {
          const componentIndex = inRowComponentIndex(sequence, rowIndex, column, entries.length);
          const entry = entries[componentIndex];
          const along = b.start + column * b.step,
            point = coords(along, across);
          result.points.push({
            ...point,
            areaId: area.id,
            rowIndex,
            componentId: entry.id,
            plant: entry.plant,
            positionId: plantPositionId(rowIndex, componentIndex, column),
          });
          count.plants++;
          count.components.find((component) => component.componentId === entry.id)!.plants++;
          region(
            {
              ...b,
              entry,
              intervalStart: column ? along - b.step / 2 : b.intervalStart,
              intervalEnd: column + 1 < b.count ? along + b.step / 2 : b.intervalEnd,
            },
            acrossStart,
            acrossEnd,
          );
          if (column + 1 < b.count) {
            const next = entries[inRowComponentIndex(sequence, rowIndex, column + 1, entries.length)],
              end = coords(along + b.step, across);
            result.rowGuides.push({
              areaId: area.id,
              rowIndex,
              componentId: entry.id,
              x1Cm: point.xCm,
              y1Cm: point.yCm,
              x2Cm: end.xCm,
              y2Cm: end.yCm,
            });
            warn('transition-spacing', b.step, [entry.plant.plantSpacingCm, next.plant.plantSpacingCm], rowIndex, [
              entry.id,
              next.id,
            ]);
          }
        }
        if (rowIndex + 1 < item.rows)
          warn(
            'row-spacing',
            item.rowPosition(rowIndex + 1) - across,
            entries.map((entry) => entry.plant.rowSpacingCm),
            rowIndex,
            entries.map((entry) => entry.id),
          );
      }
      continue;
    }
    for (let rowIndex = 0; rowIndex < item.rows; rowIndex++) {
      const across = item.rowPosition(rowIndex);
      const selectedBands = area.pattern.kind === 'alternating' ? [item.bands[rowIndex % entries.length]] : item.bands;
      for (const b of selectedBands) {
        const componentIndex = componentIndices.get(b.entry.id)!;
        for (let column = 0; column < b.count; column++)
          result.points.push({
            ...coords(b.start + column * b.step, across),
            areaId: area.id,
            rowIndex,
            componentId: b.entry.id,
            plant: b.entry.plant,
            positionId: plantPositionId(rowIndex, componentIndex, column),
          });
        count.plants += b.count;
        count.components.find((component) => component.componentId === b.entry.id)!.plants += b.count;
        if (b.count) {
          const start = coords(b.start, across),
            end = coords(b.end, across);
          result.rowGuides.push({
            areaId: area.id,
            rowIndex,
            componentId: b.entry.id,
            x1Cm: start.xCm,
            y1Cm: start.yCm,
            x2Cm: end.xCm,
            y2Cm: end.yCm,
          });
        }
        if (b.count > 1) warn('plant-spacing', b.step, [b.entry.plant.plantSpacingCm], rowIndex, [b.entry.id]);
        if (area.pattern.kind === 'alternating')
          region(
            b,
            rowIndex ? (item.rowPosition(rowIndex - 1) + across) / 2 : item.alongWidth ? area.yCm : area.xCm,
            rowIndex + 1 < item.rows
              ? (across + item.rowPosition(rowIndex + 1)) / 2
              : item.alongWidth
                ? area.yCm + area.lengthCm
                : area.xCm + area.widthCm,
          );
      }
      if (rowIndex + 1 < item.rows) {
        const adjacent =
          area.pattern.kind === 'alternating'
            ? [entries[rowIndex % entries.length], entries[(rowIndex + 1) % entries.length]]
            : entries;
        warn(
          'row-spacing',
          item.rowPosition(rowIndex + 1) - across,
          adjacent.map((entry) => entry.plant.rowSpacingCm),
          rowIndex,
          adjacent.map((entry) => entry.id),
        );
      }
    }
    if (area.pattern.kind !== 'alternating')
      for (const b of item.bands)
        region(
          b,
          item.alongWidth ? area.yCm : area.xCm,
          item.alongWidth ? area.yCm + area.lengthCm : area.xCm + area.widthCm,
        );
  }
  const pendingComponents = new Map(
    areas
      .filter((area) => area.pendingTransplantCropKeys?.length)
      .map((area) => [
        area.id,
        new Set(
          patternComponents(area.pattern)
            .filter(({ plant }) => area.pendingTransplantCropKeys?.includes(plantSelectionKey(plant)))
            .map(({ id }) => id),
        ),
      ]),
  );
  const occupied = new Map(
    areas.flatMap((area) =>
      area.occupiedPlantPositions === undefined ? [] : [[area.id, new Set(area.occupiedPlantPositions)] as const],
    ),
  );
  if (!pendingComponents.size && !occupied.size) return result;
  const planted = ({ areaId, componentId }: { areaId: string; componentId: string }) =>
    !pendingComponents.get(areaId)?.has(componentId);
  const points = result.points.filter(
    (point) => planted(point) && (occupied.get(point.areaId)?.has(point.positionId) ?? true),
  );
  const occupiedCounts = new Map<string, { rows: Set<number>; components: Map<string, number> }>();
  for (const point of points) {
    if (!occupied.has(point.areaId)) continue;
    const item = occupiedCounts.get(point.areaId) ?? { rows: new Set<number>(), components: new Map<string, number>() };
    item.rows.add(point.rowIndex);
    item.components.set(point.componentId, (item.components.get(point.componentId) ?? 0) + 1);
    occupiedCounts.set(point.areaId, item);
  }
  const fullCounts = new Map(
    result.counts.map((count) => [
      count.areaId,
      new Map(count.components.map((component) => [component.componentId, component.plants])),
    ]),
  );
  const fullComponent = ({ areaId, componentId }: { areaId: string; componentId: string }) =>
    planted({ areaId, componentId }) &&
    (!occupied.has(areaId) ||
      fullCounts.get(areaId)?.get(componentId) === occupiedCounts.get(areaId)?.components.get(componentId));
  const occupiedAreas = new Map(areas.filter((area) => occupied.has(area.id)).map((area) => [area.id, area]));
  const partialRegions = points
    .filter((point) => occupied.has(point.areaId) && !fullComponent(point))
    .map(({ xCm, yCm, areaId, componentId, plant }) => {
      const area = occupiedAreas.get(areaId)!;
      const left = Math.max(area.xCm, xCm - HALF_CELL_CM),
        top = Math.max(area.yCm, yCm - HALF_CELL_CM);
      return {
        areaId,
        componentId,
        plant,
        xCm: left,
        yCm: top,
        widthCm: Math.min(area.xCm + area.widthCm, xCm + HALF_CELL_CM) - left,
        lengthCm: Math.min(area.yCm + area.lengthCm, yCm + HALF_CELL_CM) - top,
      };
    });
  return {
    ...result,
    points,
    rowGuides: result.rowGuides.filter(fullComponent),
    regions: [...result.regions.filter(fullComponent), ...partialRegions],
    warnings: result.warnings.filter(({ areaId, componentIds }) =>
      componentIds.every((componentId) => fullComponent({ areaId, componentId })),
    ),
    counts: result.counts.map((count) => {
      if (occupied.has(count.areaId)) {
        const item = occupiedCounts.get(count.areaId);
        const components = count.components.flatMap((component) => {
          const plants = item?.components.get(component.componentId);
          return plants ? [{ ...component, plants }] : [];
        });
        return {
          ...count,
          rows: item?.rows.size ?? 0,
          components,
          plants: components.reduce((total, component) => total + component.plants, 0),
        };
      }
      if (!pendingComponents.has(count.areaId)) return count;
      const components = count.components.filter(({ componentId }) => planted({ areaId: count.areaId, componentId }));
      return { ...count, components, plants: components.reduce((total, component) => total + component.plants, 0) };
    }),
  };
}
