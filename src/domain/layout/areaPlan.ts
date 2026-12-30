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
import type { Bed } from './bed';
import type { CropSnapshot } from './cropSnapshot';
import { cropLabel } from './cropSnapshot';
import type { SizeCm } from './garden';
import type { RectCm } from './geometry';
import { contains } from './geometry';
import type { MulchLayer } from './mulchPlan';
import type { ClearanceSettings, PlantClearances } from './plantClearances';
import { patternComponents } from './rowPattern';
import type { MixedPattern, RowPattern } from './rowPattern';
import type { Succession } from './succession';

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

/** What became of a plant that still stands where it grew: it died, or came to the end of its cycle. */
export const spentPlantStates = ['dead', 'finished'] as const;

export type SpentPlant = (typeof spentPlantStates)[number];

export type SeedSelection =
  | { readonly kind: 'crop'; readonly crop: CropSnapshot }
  | { readonly kind: 'mixture'; readonly mixture: SeedMixtureSnapshot };

type AreaBase = RectCm & {
  readonly id: string;
  readonly name: string;
  readonly purpose: AreaPurpose;
  readonly mulch: readonly MulchLayer[];
  /** Its layers of mulch are laid on different days; without it, all at once. Only a draft has it. */
  readonly mulchByLayer?: true;
};

export type PatternRowArea = AreaBase & {
  readonly kind: 'rows';
  readonly rowDirection: RowDirection;
  readonly rowCount: number | null;
  readonly rowSpacingCm: number;
  readonly pattern: RowPattern;
  /** The most plants the area takes however large it is; without one, as many as fit. */
  readonly maxPlants?: number;
  /** The turns it is planted in, a part at a time; without them, all at once. Only a draft has it. */
  readonly succession?: Succession;
  readonly clearancesCm?: PlantClearances;
  readonly occupiedPlantPositions?: readonly string[];
  /** The plants that stand spent, each position with what became of it. Only a recorded garden has it. */
  readonly spentPlantPositions?: Readonly<Record<string, SpentPlant>>;
  /** The standing plants a draft takes out. Only a draft has it. */
  readonly removedPlantPositions?: readonly string[];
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
    areas: plan.areas.map((area) => (area.kind === 'rows' ? withEveryPosition(area) : area)),
  };
}

/** The distance from the border a row area starts with: the widest its crops have. */
export function defaultBorderCm(area: PatternRowArea): number {
  return Math.max(
    ...patternComponents(area.pattern).map(
      (component) => component.crop.borderDistanceCm ?? DEFAULT_BORDER_DISTANCE_CM,
    ),
  );
}

/** The clearances a row asks for and the distance its crops give the other sides. */
export const rowClearanceSettings = (area: PatternRowArea): ClearanceSettings => ({
  clearancesCm: area.clearancesCm,
  defaultClearanceCm: defaultBorderCm(area),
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

/** The area as bare ground, in its place, under its name and its mulch. */
export function withoutPlants(area: PlanArea): UnplantedArea {
  const { id, name, xCm, yCm, widthCm, lengthCm, mulch, mulchByLayer } = area;
  const place = { id, name, xCm, yCm, widthCm, lengthCm, mulch, ...(mulchByLayer && { mulchByLayer }) };
  return { ...place, kind: 'unplanted', purpose: 'crop', prepared: true };
}

/** The area as one still to plant, in its place: a copy whose identifiers no record knows, with every position free. */
export function replantedArea(area: PlanArea): PlanArea {
  const [copy] = copyAreaPlan({ version: AREA_PLAN_FORMAT, respectAreaSpacing: false, areas: [area] }).areas;
  return copy.kind === 'rows' ? withEveryPosition(copy) : copy;
}

/** A row area with every position of its layout: without which are planted, spent or taken out. */
export function withEveryPosition(area: PatternRowArea): PatternRowArea {
  const {
    occupiedPlantPositions: _standing,
    spentPlantPositions: _spent,
    removedPlantPositions: _removed,
    ...free
  } = area;
  return free;
}

function withNewComponentIds(area: PlanArea): PlanArea {
  if (area.kind !== 'rows' || area.pattern.kind === 'single') return area;
  const components = area.pattern.components.map((component) => ({ ...component, id: crypto.randomUUID() }));
  return { ...area, pattern: { ...area.pattern, components } };
}
