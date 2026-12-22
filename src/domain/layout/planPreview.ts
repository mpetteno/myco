/*
 * The plants of a plan as every screen and summary reads them: for each row area, its points,
 * row guides, crop regions, spacing warnings and counts, drawn by patternGeometry.ts. Only the
 * rows are looked at, so a problem in another area or in the plan's own fields hides no plant;
 * whether a plan can be saved is validateAreaPlan's question. A preview is kept for the plan
 * object and bed size it was made for, as a plan is never changed in place. See docs/areas.md.
 */

import type { Message } from '@/shared/i18n/i18n';
import type { Mutable } from '@/shared/types/mutable';

import { AREA_PLAN_FORMAT, plannedLayout, rowAreas } from './areaPlan';
import type { BedAreaPlan, PatternRowArea } from './areaPlan';
import { checkAreaPlan } from './areaPlanValidation';
import type { GardenDimensions } from './garden';
import { drawPatternRows } from './patternGeometry';
import type {
  CropCount,
  PatternGuide,
  PatternPoint,
  PatternRegion,
  PatternRows,
  PatternWarning,
} from './patternGeometry';
import type { PlantSnapshot } from './plantingPlan';
import { plantSelectionKey } from './plantingPlan';

/** A row guide as drawn: warned when a spacing beside its row is below what its crops advise. */
export type PlantRowGuide = PatternGuide & { readonly warning: boolean };

/** The plants of one row area. */
export type AreaPreview = {
  readonly points: readonly PatternPoint[];
  readonly rowGuides: readonly PlantRowGuide[];
  readonly regions: readonly PatternRegion[];
  readonly warnings: readonly PatternWarning[];
  readonly plants: number;
  readonly rows: number;
  readonly components: readonly CropCount[];
};

/**
 * The plants of a plan: each row area's under its id, in the plan's order, and every point and
 * guide of them in the same order. A plan whose rows cannot be laid out has none, only the reason.
 */
export type PlanPreview = {
  readonly error: Message | null;
  readonly areas: ReadonlyMap<string, AreaPreview>;
  readonly points: readonly PatternPoint[];
  readonly rowGuides: readonly PlantRowGuide[];
};

/** The plants of one crop and the areas holding it, as the recaps total them. */
export type PlantTotal = {
  readonly id: string;
  readonly name: string;
  readonly plants: number;
  readonly areas: number;
};

// The previews of one plan object for the last bed size asked: as shown and as planned.
type Kept = { readonly widthCm: number; readonly lengthCm: number; shown?: PlanPreview; planned?: PlanPreview };

const kept = new WeakMap<BedAreaPlan, Kept>();

const NO_PLANTS: PlanPreview = { error: null, areas: new Map(), points: [], rowGuides: [] };

/**
 * The plants of a plan's rows. `planned` shows every position of the layout, planted, waiting
 * or cleared, as the clearance fields edit them, instead of what is in the ground. The same plan
 * object and bed size give the same preview back.
 */
export function previewPlan(
  plan: BedAreaPlan | null | undefined,
  bed: GardenDimensions,
  { planned = false }: { planned?: boolean } = {},
): PlanPreview {
  if (!plan) return NO_PLANTS;
  const known = kept.get(plan);
  const entry =
    known?.widthCm === bed.widthCm && known.lengthCm === bed.lengthCm
      ? known
      : { widthCm: bed.widthCm, lengthCm: bed.lengthCm };
  kept.set(plan, entry);
  if (planned) return (entry.planned ??= rowsPreview(rowAreas(plannedLayout(plan)), bed));
  return (entry.shown ??= rowsPreview(rowAreas(plan), bed));
}

/** The plants and areas of each crop of a preview, in the plan's order; an area counts once for a crop it holds twice. */
export function plantTotalsByType(preview: PlanPreview, label: (crop: PlantSnapshot) => string): PlantTotal[] {
  const totals = new Map<string, Mutable<PlantTotal>>();
  for (const area of preview.areas.values()) {
    const held = new Set<string>();
    for (const { crop, plants } of area.components) {
      const id = plantSelectionKey(crop),
        total = totals.get(id) ?? { id, name: label(crop), plants: 0, areas: 0 };
      total.plants += plants;
      if (!held.has(id)) total.areas++;
      held.add(id);
      totals.set(id, total);
    }
  }
  return [...totals.values()];
}

// The row areas alone, as a plan of their own, checked, drawn and split by area.
function rowsPreview(rows: readonly PatternRowArea[], bed: GardenDimensions): PlanPreview {
  if (!rows.length) return NO_PLANTS;
  const checked = checkAreaPlan(
    {
      version: AREA_PLAN_FORMAT,
      respectAreaSpacing: false,
      areas: rows.map((row) => ({ ...row, purpose: 'crop', name: '', mulch: [] })),
    },
    bed,
  );
  if (checked.error) return { ...NO_PLANTS, error: checked.error };
  const drawn = drawPatternRows(checked.rows, checked.layouts);
  const rowGuides = warnedGuides(drawn);
  const points = byArea(drawn.points),
    guides = byArea(rowGuides),
    regions = byArea(drawn.regions),
    warnings = byArea(drawn.warnings);
  const areas = new Map(
    drawn.counts.map(({ areaId, plants, rows: rowCount, components }) => [
      areaId,
      {
        points: points.get(areaId) ?? [],
        rowGuides: guides.get(areaId) ?? [],
        regions: regions.get(areaId) ?? [],
        warnings: warnings.get(areaId) ?? [],
        plants,
        rows: rowCount,
        components,
      },
    ]),
  );
  return { error: null, areas, points: drawn.points, rowGuides };
}

// A row-spacing warning is about the gap after its row, so it marks the rows on both sides.
function warnedGuides({ rowGuides, warnings }: PatternRows): PlantRowGuide[] {
  const warned = new Set(
    warnings.flatMap((warning) =>
      (warning.kind === 'row-spacing' ? [warning.rowIndex, warning.rowIndex + 1] : [warning.rowIndex]).flatMap(
        (rowIndex) => warning.componentIds.map((id) => JSON.stringify([warning.areaId, rowIndex, id])),
      ),
    ),
  );
  return rowGuides.map((guide) => ({
    ...guide,
    warning: warned.has(JSON.stringify([guide.areaId, guide.rowIndex, guide.componentId])),
  }));
}

// The items of each area, in their order.
function byArea<Item extends { readonly areaId: string }>(items: readonly Item[]): Map<string, Item[]> {
  const groups = new Map<string, Item[]>();
  for (const item of items) {
    const group = groups.get(item.areaId);
    if (group) group.push(item);
    else groups.set(item.areaId, [item]);
  }
  return groups;
}
