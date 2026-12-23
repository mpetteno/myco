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

import type { RowDirection } from './areaRows';
import type { RowLayoutArea } from './balancedAreaLayout';
import type { Bed } from './bed';
import type { CropSnapshot } from './cropSnapshot';
import { cropEntryName, cropLabel } from './cropSnapshot';
import type { SizeCm } from './garden';
import type { RectCm } from './geometry';
import { contains } from './geometry';
import type { MulchLayer } from './mulchPlan';
import type { ClearanceSettings, PlantClearances } from './plantClearances';
import { patternComponents } from './rowPattern';
import type { MixedPattern, RowPattern } from './rowPattern';

export const MAX_AREAS = 12;

/** The number the stored plan carries as its format, as in the database. */
export const AREA_PLAN_FORMAT = 6;

/** The most seed an area can be sown with, in grams per square metre. */
export const MAX_SOWING_DENSITY_G_PER_M2 = 1_000_000;

/** How a planted area is planted. */
export const areaKinds = ['rows', 'broadcast'] as const;

export type AreaKind = (typeof areaKinds)[number];

/** What an area grows for. */
export const areaPurposes = ['crop', 'green_manure'] as const;

export type AreaPurpose = (typeof areaPurposes)[number];

export type SeedSelection =
  | { readonly kind: 'crop'; readonly crop: CropSnapshot }
  | { readonly kind: 'mixture'; readonly mixture: SeedMixtureSnapshot };

type AreaBase = RectCm & {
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

export type AreaPlan = {
  readonly version: typeof AREA_PLAN_FORMAT;
  readonly respectAreaSpacing: false;
  readonly areas: readonly PlanArea[];
};

export type SingleCrop = Extract<RowPattern, { readonly kind: 'single' }>;

/** A place work is about: a bed, one area of a bed, or neither for the whole garden. */
export type AreaScope = { readonly bedId?: string; readonly areaId?: string };

/** One text for a bed and an area of it, to group and to look up by: the same for the same place. */
export const areaKey = ({ bedId, areaId }: AreaScope): string => JSON.stringify([bedId, areaId]);

export const emptyAreaPlan = (): AreaPlan => ({ version: AREA_PLAN_FORMAT, respectAreaSpacing: false, areas: [] });

export const seedLabel = (selection: SeedSelection, t: Translator = english): string =>
  selection.kind === 'crop' ? cropLabel(selection.crop) : selection.mixture.name || t('editor.chooseMixture');

export const emptyMixtureSelection = (): SeedSelection => ({
  kind: 'mixture',
  mixture: { id: '', name: '', notes: '', version: 1, components: [] },
});

/** The row areas of a plan, in order. A preview numbers its counts and points by this list. */
export function rowAreas(plan: AreaPlan | undefined): PatternRowArea[] {
  return plan?.areas.filter((area): area is PatternRowArea => area.kind === 'rows') ?? [];
}

/** The pattern of a row area that mixes crops, which bed advice suggests companions for. */
export function mixedPattern(area?: PlanArea): MixedPattern | undefined {
  const pattern = area?.kind === 'rows' ? area.pattern : undefined;
  return pattern?.kind === 'single' ? undefined : pattern;
}

/** The plan with every row area laid out in full, whatever was planted or harvested. */
export function plannedLayout(plan: AreaPlan): AreaPlan {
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
export function minimumBorderCm(area: PatternRowArea): number {
  return Math.max(
    ...patternComponents(area.pattern).map(
      (component) => component.crop.borderDistanceCm ?? DEFAULT_BORDER_DISTANCE_CM,
    ),
  );
}

/** The clearances a row asks for and the smallest its crops allow. */
export const rowClearanceSettings = (area: PatternRowArea): ClearanceSettings => ({
  clearancesCm: area.clearancesCm,
  minimumClearanceCm: minimumBorderCm(area),
});

/** How a row of one crop is laid out, from its own settings alone. */
export const singleRowLayout = (area: PatternRowArea, crop: SingleCrop): RowLayoutArea => ({
  ...area,
  plantSpacingCm: crop.plantSpacingCm,
  minimumClearanceCm: minimumBorderCm(area),
  cropName: cropEntryName(crop.crop),
});

/** The areas of a plan that have mulch, in order: what the drawing, the estimate and the work read. */
export const mulchedAreas = (plan: AreaPlan | undefined): readonly PlanArea[] =>
  plan?.areas.filter((area) => area.mulch.length > 0) ?? [];

export function areaPlanFromBed(bed: Bed): AreaPlan {
  return bed.areaPlan ? structuredClone(bed.areaPlan) : emptyAreaPlan();
}

export function areasFit(plan: AreaPlan | undefined, bed: SizeCm): boolean {
  return !plan || plan.areas.every((area) => contains(bed, area));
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
            name: cropLabel(item.crop),
            grams: (total * item.percentage) / FULL_PERCENT,
          }))
        : [],
  };
}

export function copyAreaPlan(plan: AreaPlan): AreaPlan {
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
  const components = area.pattern.components.map((component) => ({ ...component, id: crypto.randomUUID() }));
  return { ...area, pattern: { ...area.pattern, components } };
}
