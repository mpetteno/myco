/*
 * The plants of a plan as every screen and summary reads them: for each row area, its points,
 * row guides, crop regions, spacing warnings and counts, drawn by planPreviewRows.ts. Only the
 * rows are looked at, so a problem in another area or in the plan's own fields hides no plant;
 * whether a plan can be saved is validateAreaPlan's question. A preview is kept for the plan
 * object and bed size it was made for, as a plan is never changed in place. See docs/areas.md.
 */

import type { Message } from '@/shared/i18n/i18n';

import { AREA_PLAN_FORMAT, plannedLayout, rowAreas } from './areaPlan';
import type { AreaPlan, PatternRowArea } from './areaPlan';
import { checkAreaPlan } from './areaPlanValidation';
import type { CropSnapshot } from './cropSnapshot';
import { cropSelectionKey } from './cropSnapshot';
import type { SizeCm } from './garden';
import { drawPatternRows } from './planPreviewRows';
import type {
  CropCount,
  PatternGuide,
  PatternPoint,
  PatternRegion,
  PatternRows,
  PatternWarning,
} from './planPreviewRows';
import { addSpent } from './spentPlants';
import type { SpentCount } from './spentPlants';

/** A row guide as drawn: warned when a spacing beside its row is below what its crops advise. */
export type PlantRowGuide = PatternGuide & { readonly warning: boolean };

/** The plants of one row area: `plants` are the living ones, `points` every plant that stands. */
export type AreaPreview = SpentCount & {
  readonly points: readonly PatternPoint[];
  /** Its places without a plant, while it has some plants in the ground. */
  readonly emptyPlaces: readonly PatternPoint[];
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
  readonly emptyPlaces: readonly PatternPoint[];
  readonly rowGuides: readonly PlantRowGuide[];
};

/** The living plants of one crop, those that stand spent and the areas holding it, as the summaries total them. */
export type PlantTotal = SpentCount & {
  readonly id: string;
  readonly crop: CropSnapshot;
  readonly plants: number;
  readonly areas: number;
};

// The previews of one plan object for the last bed size asked: as shown and as planned.
type Kept = { readonly widthCm: number; readonly lengthCm: number; shown?: PlanPreview; planned?: PlanPreview };

const kept = new WeakMap<AreaPlan, Kept>();

const NO_PLANTS: PlanPreview = { error: null, areas: new Map(), points: [], emptyPlaces: [], rowGuides: [] };

/**
 * The plants of a plan's rows. `planned` shows every position of the layout, planted, waiting
 * or cleared, as the clearance fields edit them, instead of what is in the ground. The same plan
 * object and bed size give the same preview back.
 */
export function previewPlan(
  plan: AreaPlan | null | undefined,
  bed: SizeCm,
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
export function plantTotalsByCrop(preview: PlanPreview): PlantTotal[] {
  const totals = new Map<string, PlantTotal>();
  for (const area of preview.areas.values()) {
    const held = new Set<string>();
    for (const count of area.components) {
      const id = cropSelectionKey(count.crop),
        total = totals.get(id) ?? { id, crop: count.crop, plants: 0, areas: 0 };
      totals.set(id, addPlantTotals(total, { ...count, areas: held.has(id) ? 0 : 1 }));
      held.add(id);
    }
  }
  return [...totals.values()];
}

/** Two totals of one crop as one, under the first's name. */
export const addPlantTotals = (total: PlantTotal, more: Omit<PlantTotal, 'id' | 'crop'>): PlantTotal => ({
  id: total.id,
  crop: total.crop,
  plants: total.plants + more.plants,
  areas: total.areas + more.areas,
  ...addSpent(total, more),
});

/** How many of the plants that stand are living: neither dead nor at the end of their cycle. */
export const livingPlants = (points: readonly PatternPoint[]): number => points.filter((point) => !point.state).length;

// The row areas alone, as a plan of their own, checked, drawn and split by area.
function rowsPreview(rows: readonly PatternRowArea[], bed: SizeCm): PlanPreview {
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
    emptyPlaces = byArea(drawn.emptyPlaces),
    guides = byArea(rowGuides),
    regions = byArea(drawn.regions),
    warnings = byArea(drawn.warnings);
  const areas = new Map(
    drawn.counts.map(({ areaId, rows: rowCount, ...counted }) => [
      areaId,
      {
        ...counted,
        points: points.get(areaId) ?? [],
        emptyPlaces: emptyPlaces.get(areaId) ?? [],
        rowGuides: guides.get(areaId) ?? [],
        regions: regions.get(areaId) ?? [],
        warnings: warnings.get(areaId) ?? [],
        rows: rowCount,
      },
    ]),
  );
  return { error: null, areas, points: drawn.points, emptyPlaces: drawn.emptyPlaces, rowGuides };
}

// A row-spacing warning is about the gap from its row to the next one of its crop, so it marks both rows.
function warnedGuides({ rowGuides, warnings }: PatternRows): PlantRowGuide[] {
  const warned = new Set(
    warnings.flatMap((warning) =>
      (warning.toRowIndex === undefined ? [warning.rowIndex] : [warning.rowIndex, warning.toRowIndex]).flatMap(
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
