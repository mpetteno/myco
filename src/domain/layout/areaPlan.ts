/*
 * The area plan of a bed: its areas and what each holds. A row area always holds a pattern,
 * and the stored format number is 6, as in the database. See docs/areas.md.
 */

import { DEFAULT_BORDER_DISTANCE_CM } from '@/domain/catalogue/catalogue';
import type { SeedMixtureSnapshot } from '@/domain/catalogue/seedMixture';
import { english } from '@/shared/i18n/i18n';
import type { Translator } from '@/shared/i18n/i18n';
import { CM2_PER_M2 } from '@/shared/units/area';
import { FULL_PERCENT } from '@/shared/units/percent';

import type { RowLayoutArea } from './balancedAreaLayout';
import type { Bed, BedBounds } from './bed';
import type { GardenDimensions } from './garden';
import type { BedMulchPlan, MulchLayer } from './mulchPlan';
import type { ClearanceArea, PlantClearances } from './plantClearances';
import type { PlantSnapshot, RowDirection } from './plantingPlan';
import { plantLabel } from './plantingPlan';
import { patternComponents, plantedPatternComponents } from './rowPattern';
import type { RowPattern } from './rowPattern';

export const MAX_AREAS = 12;

/** The number the stored plan carries as its format, as in the database. */
export const AREA_PLAN_FORMAT = 6;

/** The most seed an area can be sown with, in grams per square metre. */
export const MAX_SOWING_DENSITY = 1_000_000;

/** How a planted area is planted. */
export const areaKinds = ['rows', 'broadcast'] as const;

export type AreaKind = (typeof areaKinds)[number];

/** What an area grows for. */
export const areaPurposes = ['crop', 'green_manure'] as const;

export type AreaPurpose = (typeof areaPurposes)[number];

export type SeedSelection =
  | { readonly kind: 'crop'; readonly crop: PlantSnapshot }
  | { readonly kind: 'mixture'; readonly mixture: SeedMixtureSnapshot };

type AreaBase = BedBounds & {
  readonly id: string;
  readonly name: string;
  readonly purpose: AreaPurpose;
  readonly mulch: readonly MulchLayer[];
};

export type PatternRowArea = AreaBase & {
  readonly kind: 'rows';
  readonly rowDirection: RowDirection;
  readonly rowCount: number | null;
  readonly rowSpacingCm: number;
  readonly pattern: RowPattern;
  readonly clearancesCm?: PlantClearances;
  readonly occupiedPlantPositions?: readonly string[];
};

export type BroadcastArea = AreaBase & {
  readonly kind: 'broadcast';
  readonly sowing: SeedSelection;
  readonly density: number;
  readonly densityUnit: 'g_m2';
};

/** Left where a draft removed the planting; the editor cannot create this kind. */
export type UnplantedArea = AreaBase & { readonly kind: 'unplanted'; readonly prepared: true };

export type PlanArea = PatternRowArea | BroadcastArea | UnplantedArea;

export type BedAreaPlan = {
  readonly version: typeof AREA_PLAN_FORMAT;
  readonly respectAreaSpacing: false;
  readonly areas: readonly PlanArea[];
};

export type SingleCrop = Extract<RowPattern, { readonly kind: 'single' }>;

/** A place work is about: a bed, one area of a bed, or neither for the whole garden. */
export type AreaScope = { readonly bedId?: string; readonly areaId?: string };

/** One text for a bed and an area of it, to group and to look up by: the same for the same place. */
export const areaKey = ({ bedId, areaId }: AreaScope): string => JSON.stringify([bedId, areaId]);

export const emptyAreaPlan = (): BedAreaPlan => ({ version: AREA_PLAN_FORMAT, respectAreaSpacing: false, areas: [] });

/**
 * Display names always follow the most specific saved planting selection; an area with nothing
 * planned is called by its own name, when it has one. The English twin of the catalogue text's
 * `area`, which also translates the names.
 */
export function areaLabel(area: PlanArea, t: Translator = english): string {
  if (area.kind === 'rows') {
    if (area.occupiedPlantPositions?.length === 0) return t('editor.unplanted');
    const names = plantedPatternComponents(area.pattern, area.occupiedPlantPositions).map(
      (entry) => entry.crop.cultivarName || entry.crop.name || t('editor.chooseCrop'),
    );
    if (!names.length) return t('editor.unplanted');
    return area.pattern.kind === 'single'
      ? names[0]
      : `${t(area.pattern.kind === 'alternating' ? 'editor.alternatingRows' : 'editor.alternatingPlants')} · ${names.join(' → ')}`;
  }
  if (area.kind === 'broadcast')
    return area.sowing.kind === 'crop'
      ? area.sowing.crop.cultivarName || area.sowing.crop.name
      : area.sowing.mixture.name || t('editor.chooseMixture');
  return area.name || t('editor.unplanted');
}

export const seedLabel = (selection: SeedSelection, t: Translator = english): string =>
  selection.kind === 'crop' ? plantLabel(selection.crop) : selection.mixture.name || t('editor.chooseMixture');

export const emptyMixtureSelection = (): SeedSelection => ({
  kind: 'mixture',
  mixture: { id: '', name: '', notes: '', version: 1, components: [] },
});

/** The row areas of a plan, in order. A preview numbers its counts and points by this list. */
export function rowAreas(plan: BedAreaPlan | undefined): PatternRowArea[] {
  return plan?.areas.filter((area): area is PatternRowArea => area.kind === 'rows') ?? [];
}

/** The plan with every row area laid out in full, whatever was planted or harvested. */
export function plannedLayout(plan: BedAreaPlan): BedAreaPlan {
  return {
    ...plan,
    areas: plan.areas.map((area) => {
      if (area.kind !== 'rows') return area;
      const { occupiedPlantPositions: _occupied, ...layout } = area;
      return layout;
    }),
  };
}

/** The smallest distance from the border that every crop of a row allows. */
export function patternMinimum(area: PatternRowArea): number {
  return Math.max(
    ...patternComponents(area.pattern).map((entry) => entry.crop.borderDistanceCm ?? DEFAULT_BORDER_DISTANCE_CM),
  );
}

/** The clearances a row asks for and the smallest its crops allow. */
export const rowClearances = (area: PatternRowArea): ClearanceArea => ({
  clearancesCm: area.clearancesCm,
  minimumClearanceCm: patternMinimum(area),
});

/** How a row of one crop is laid out, from its own settings alone. */
export const singleRowLayout = (area: PatternRowArea, crop: SingleCrop): RowLayoutArea => ({
  ...area,
  plantSpacingCm: crop.plantSpacingCm,
  minimumClearanceCm: patternMinimum(area),
  cropName: crop.crop.name,
});

export function areaMulchPlan(plan: BedAreaPlan, label: (area: PlanArea) => string = areaLabel): BedMulchPlan {
  return {
    version: 1,
    areas: plan.areas
      .filter((area) => area.mulch.length > 0)
      .map((area) => ({
        id: area.id,
        name: label(area),
        xCm: area.xCm,
        yCm: area.yCm,
        widthCm: area.widthCm,
        lengthCm: area.lengthCm,
        layers: area.mulch,
      })),
  };
}

export function areaPlanFromBed(bed: Bed): BedAreaPlan {
  return bed.areaPlan ? structuredClone(bed.areaPlan) : emptyAreaPlan();
}

export function savedMulchPlan(bed: Bed, label?: (area: PlanArea) => string): BedMulchPlan | undefined {
  return bed.areaPlan ? areaMulchPlan(bed.areaPlan, label) : undefined;
}

export function areasFit(plan: BedAreaPlan | undefined, bed: GardenDimensions): boolean {
  return (
    !plan ||
    plan.areas.every(
      (area) =>
        area.xCm >= 0 &&
        area.yCm >= 0 &&
        area.xCm + area.widthCm <= bed.widthCm &&
        area.yCm + area.lengthCm <= bed.lengthCm,
    )
  );
}

export function sowingQuantity(area: BroadcastArea): {
  total: number;
  components: readonly { name: string; grams: number }[];
} {
  const total = (area.density * area.widthCm * area.lengthCm) / CM2_PER_M2;
  return {
    total,
    components:
      area.sowing.kind === 'mixture'
        ? area.sowing.mixture.components.map((item) => ({
            name: plantLabel(item.crop),
            grams: (total * item.percentage) / FULL_PERCENT,
          }))
        : [],
  };
}

export function copyAreaPlan(plan: BedAreaPlan): BedAreaPlan {
  const copy = structuredClone(plan);
  return {
    ...copy,
    areas: copy.areas.map((area) => ({
      ...withNewComponentIds(area),
      id: crypto.randomUUID(),
      mulch: area.mulch.map((layer) => ({ ...layer, id: crypto.randomUUID() })),
    })),
  };
}

function withNewComponentIds(area: PlanArea): PlanArea {
  if (area.kind !== 'rows' || area.pattern.kind === 'single') return area;
  const entries = area.pattern.entries.map((entry) => ({ ...entry, id: crypto.randomUUID() }));
  return { ...area, pattern: { ...area.pattern, entries } };
}
