import type { GardenDimensions } from '../garden/garden';
import { areaRowLayout } from './areaRowLayout';
import { effectiveClearances } from './plantClearances';
import { previewPlanting } from './plantingGeometry';
import type { BedPlantingPlan, PlantingArea } from './plantingPlan';
import { patternComponents } from './rowPattern';

type PointCm = { xCm: number; yCm: number };
export type AreaMeasurement = {
  id: string;
  kind: 'border' | 'row-gap' | 'plant-gap' | 'area-gap';
  distanceCm: number;
  recommendedCm: number | null;
  warning: boolean;
  start: PointCm;
  end: PointCm;
};

export function getAreaMeasurements(
  plan: BedPlantingPlan,
  area: PlantingArea,
  bed: GardenDimensions,
): AreaMeasurement[] {
  if (plan.version === 6) {
    const preview = previewPlanting(plan, bed),
      index = plan.areas.findIndex((row) => row.id === area.id);
    const points = preview.points.filter((point) => point.areaIndex === index);
    if (preview.error || !points.length) return [];
    const alongWidth = area.rowDirection === 'width',
      margins = effectiveClearances(area);
    const coords = (along: number, across: number) =>
      alongWidth ? { xCm: along, yCm: across } : { xCm: across, yCm: along };
    const alongOrigin = alongWidth ? area.xCm : area.yCm,
      acrossOrigin = alongWidth ? area.yCm : area.xCm;
    const alongSize = alongWidth ? area.widthCm : area.lengthCm,
      acrossSize = alongWidth ? area.lengthCm : area.widthCm;
    const along = points.map((point) => (alongWidth ? point.xCm : point.yCm)),
      across = [...new Set(points.map((point) => (alongWidth ? point.yCm : point.xCm)))].sort((a, b) => a - b);
    const measurements: AreaMeasurement[] = [];
    const add = (
      id: string,
      kind: AreaMeasurement['kind'],
      start: PointCm,
      end: PointCm,
      recommendedCm: number | null,
    ) => {
      const distanceCm = Math.abs(end.xCm - start.xCm) + Math.abs(end.yCm - start.yCm);
      measurements.push({
        id,
        kind,
        start,
        end,
        recommendedCm,
        distanceCm,
        warning: recommendedCm !== null && distanceCm < recommendedCm,
      });
    };
    const centre = alongOrigin + alongSize / 2,
      midRow = (across[0] + across.at(-1)!) / 2;
    add(
      'row-start',
      'border',
      coords(centre, acrossOrigin),
      coords(centre, across[0]),
      alongWidth ? margins.top : margins.left,
    );
    add(
      'row-end',
      'border',
      coords(centre, across.at(-1)!),
      coords(centre, acrossOrigin + acrossSize),
      alongWidth ? margins.bottom : margins.right,
    );
    add(
      'plant-start',
      'border',
      coords(alongOrigin, midRow),
      coords(Math.min(...along), midRow),
      alongWidth ? margins.left : margins.top,
    );
    add(
      'plant-end',
      'border',
      coords(Math.max(...along), midRow),
      coords(alongOrigin + alongSize, midRow),
      alongWidth ? margins.right : margins.bottom,
    );
    const entries = area.pattern
      ? patternComponents(area.pattern)
      : [{ id: 'single', plant: area.plant, plantSpacingCm: area.plantSpacingCm }];
    const recommended = (values: (number | null)[]) =>
      values.some((value) => value === null) ? null : Math.max(...(values as number[]));
    for (let row = 1; row < across.length; row++) {
      const adjacent =
        area.pattern?.kind === 'alternating'
          ? [entries[(row - 1) % entries.length], entries[row % entries.length]]
          : entries;
      add(
        `row-gap-${row}`,
        'row-gap',
        coords(centre, across[row - 1]),
        coords(centre, across[row]),
        recommended(adjacent.map((entry) => entry.plant.rowSpacingCm)),
      );
    }
    if (area.pattern?.kind === 'in-row') {
      const firstRow = points.filter((point) => point.rowIndex === 0);
      for (let i = 1; i < firstRow.length; i++) {
        const before = firstRow[i - 1],
          after = firstRow[i];
        const pair = [before, after].map((point) => entries.find((entry) => entry.id === point.componentId)!);
        add(
          `sequence-gap-${i}`,
          'plant-gap',
          before,
          after,
          recommended(pair.map((entry) => entry.plant.plantSpacingCm)),
        );
      }
    }
    return measurements;
  }
  const layout = areaRowLayout(plan, area, bed);
  if (
    layout.error ||
    layout.rows < 1 ||
    layout.columns < 1 ||
    !Number.isFinite(layout.rows) ||
    !Number.isFinite(layout.columns) ||
    layout.rows * layout.columns > 20000
  )
    return [];
  const { alongWidth, alongStart, columns, plantStep, rows, rowPosition } = layout;
  const point = (along: number, across: number): PointCm => ({
    xCm: alongWidth ? along : across,
    yCm: alongWidth ? across : along,
  });
  const alongOrigin = alongWidth ? area.xCm : area.yCm,
    acrossOrigin = alongWidth ? area.yCm : area.xCm;
  const alongSize = alongWidth ? area.widthCm : area.lengthCm,
    acrossSize = alongWidth ? area.lengthCm : area.widthCm;
  const firstRow = rowPosition(0),
    lastRow = rowPosition(rows - 1),
    lastPlant = alongStart + (columns - 1) * plantStep;
  const measurements: AreaMeasurement[] = [];
  function add(id: string, kind: AreaMeasurement['kind'], start: PointCm, end: PointCm, recommendedCm: number | null) {
    const distanceCm = Math.abs(end.xCm - start.xCm) + Math.abs(end.yCm - start.yCm);
    measurements.push({
      id,
      kind,
      start,
      end,
      distanceCm,
      recommendedCm,
      warning: recommendedCm !== null && distanceCm < recommendedCm,
    });
  }
  const rowMargin =
    plan.version === 5 && area.plant.borderDistanceCm !== undefined
      ? area.plant.borderDistanceCm
      : area.plant.rowSpacingCm === null
        ? null
        : area.plant.rowSpacingCm / 2;
  const plantMargin =
    plan.version === 5 && area.plant.borderDistanceCm !== undefined
      ? area.plant.borderDistanceCm
      : area.plant.plantSpacingCm === null
        ? null
        : area.plant.plantSpacingCm / 2;
  const near = alongOrigin + alongSize * 0.25,
    far = alongOrigin + alongSize * 0.75;
  const centre = alongOrigin + alongSize / 2;
  const margins = effectiveClearances(area);
  add(
    'row-start',
    'border',
    point(near, acrossOrigin),
    point(near, firstRow),
    plan.version === 5 ? (alongWidth ? margins.top : margins.left) : rowMargin,
  );
  add(
    'row-end',
    'border',
    point(far, lastRow),
    point(far, acrossOrigin + acrossSize),
    plan.version === 5 ? (alongWidth ? margins.bottom : margins.right) : rowMargin,
  );
  const midRow = (firstRow + lastRow) / 2;
  add(
    'plant-start',
    'border',
    point(alongOrigin, midRow),
    point(alongStart, midRow),
    plan.version === 5 ? (alongWidth ? margins.left : margins.top) : plantMargin,
  );
  add(
    'plant-end',
    'border',
    point(lastPlant, midRow),
    point(alongOrigin + alongSize, midRow),
    plan.version === 5 ? (alongWidth ? margins.right : margins.bottom) : plantMargin,
  );
  for (let index = 1; index < rows; index++)
    add(
      `row-gap-${index}`,
      'row-gap',
      point(centre, rowPosition(index - 1)),
      point(centre, rowPosition(index)),
      area.plant.rowSpacingCm,
    );
  return measurements;
}

export function actualClearances(measurements: AreaMeasurement[], area: PlantingArea) {
  const sides = area.rowDirection === 'width' ? ['top', 'bottom', 'left', 'right'] : ['left', 'right', 'top', 'bottom'];
  return Object.fromEntries(
    ['row-start', 'row-end', 'plant-start', 'plant-end'].map((id, index) => [
      sides[index],
      measurements.find((item) => item.id === id)?.distanceCm,
    ]),
  );
}

export function visibleAreaMeasurements(all: AreaMeasurement[]): AreaMeasurement[] {
  const borders = all.filter((item) => item.kind === 'border' || item.kind === 'area-gap'),
    gaps = all.filter((item) => item.kind !== 'border' && item.kind !== 'area-gap');
  if (gaps.length <= 4) return all;
  const min = gaps.reduce((a, b) => (a.distanceCm <= b.distanceCm ? a : b));
  const max = gaps.reduce((a, b) => (a.distanceCm >= b.distanceCm ? a : b));
  return [...borders, ...new Map([gaps[0], min, max, gaps.at(-1)!].map((item) => [item.id, item])).values()];
}
