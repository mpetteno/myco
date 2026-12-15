/*
 * How the bed editor changes one area: a crop or mixture picked from the catalogue, a new kind or
 * purpose, a new area, or a suggestion applied. Each returns what to change, or why it cannot.
 * See docs/areas.md, "Editor".
 */

import { replacePatternCrop } from '@/domain/advice/patternReplacement';
import type { PlantingSuggestion } from '@/domain/advice/suggestionEngine';
import type { Catalogue } from '@/domain/catalogue/catalogue';
import type { SeedMixture } from '@/domain/catalogue/seedMixture';
import { snapshotSeedMixture } from '@/domain/catalogue/seedMixture';
import type { AreaKind, AreaPurpose, BedAreaPlan, PlanArea, SeedSelection } from '@/domain/layout/areaPlan';
import { MAX_AREAS, emptyMixtureSelection } from '@/domain/layout/areaPlan';
import type { Bed } from '@/domain/layout/bed';
import { freeArea } from '@/domain/layout/plantingAreas';
import type { PlantSnapshot } from '@/domain/layout/plantingPlan';
import {
  DEFAULT_AREA_ROWS,
  FALLBACK_ROW_SPACING_CM,
  defaultRowDirection,
  snapshotPlant,
} from '@/domain/layout/plantingPlan';
import { patternComponents } from '@/domain/layout/rowPattern';
import { storageErrorText } from '@/shared/errors/gardenErrors';
import type { Translator } from '@/shared/i18n/i18n';

/** The catalogue and bed an area change draws on. */
export type AreaSources = {
  readonly catalogue: Catalogue | null;
  readonly mixtures: readonly SeedMixture[];
  readonly bed: Bed;
  readonly t: Translator;
};

/** What a change does: new values for the area, a new area, a new plan, why it cannot, or nothing. */
export type AreaEdit =
  | { readonly values: Partial<PlanArea> }
  | { readonly area: PlanArea }
  | { readonly plan: BedAreaPlan }
  | { readonly error: string }
  | null;

/** A new kind for an area, with its purpose and the crop of a mixed pattern to keep. */
export type KindChoice = { readonly kind: AreaKind; readonly purpose: AreaPurpose; readonly retainedId?: string };

// The fields every kind of area keeps when it is rebuilt.
type AreaShape = Pick<PlanArea, 'id' | 'name' | 'xCm' | 'yCm' | 'widthCm' | 'lengthCm' | 'mulch'>;

type SuggestionAction = NonNullable<PlantingSuggestion['action']>;

/** The crop or cultivar a picker key names, as a snapshot; undefined when the catalogue lacks it. */
export function plantSnapshot(catalogue: Catalogue | null, key: string): PlantSnapshot | undefined {
  const cultivar = key.startsWith('cultivar:')
    ? catalogue?.cultivars?.find((item) => item.id === key.slice(9))
    : undefined;
  const crop = catalogue?.plants.find((item) => item.id === (cultivar?.plantTypeId ?? key));
  return crop && catalogue ? snapshotPlant(crop, catalogue, cultivar) : undefined;
}

/** The values a picked crop or mixture gives the selected area, or nothing when it does not fit. */
export function plantChoice(selected: PlanArea, key: string, sources: AreaSources): AreaEdit {
  if (key.startsWith('mixture:')) return mixtureChoice(selected, key, sources);
  if (selected.purpose === 'green_manure') return null;
  const plant = plantSnapshot(sources.catalogue, key);
  if (!plant) return null;
  if (selected.kind === 'broadcast')
    return {
      values: {
        sowing: { kind: 'crop', plant },
        ...(selected.sowing.kind === 'mixture' ? { density: 0, densityUnit: 'g_m2' as const } : {}),
      },
    };
  if (selected.kind !== 'rows' || selected.pattern.kind !== 'single') return null;
  return {
    values: {
      pattern: { kind: 'single', plant, plantSpacingCm: plant.plantSpacingCm ?? 0 },
      rowSpacingCm: plant.rowSpacingCm ?? (selected.rowCount != null ? FALLBACK_ROW_SPACING_CM : 0),
    },
  };
}

/** The area rebuilt with a new kind and purpose, keeping its crop where it has one. */
export function kindChange(
  selected: PlanArea,
  { kind, purpose, retainedId }: KindChoice,
  sources: AreaSources,
): AreaEdit {
  if (selected.kind === kind && selected.purpose === purpose) return null;
  if (kind === 'rows' && purpose !== 'crop') return null;
  const { id, name, xCm, yCm, widthCm, lengthCm, mulch } = selected;
  const base = { id, name, xCm, yCm, widthCm, lengthCm, purpose, mulch };
  const plant = keptPlant(selected, retainedId, sources.catalogue);
  if (kind === 'rows')
    return plant ? { area: singleRowArea(base, plant, sources.bed) } : { error: sources.t('editor.addCropForRows') };
  if (!plant) return { error: sources.t('editor.addCropForBroadcast') };
  const sowing: SeedSelection = { kind: 'crop', plant };
  return { area: { ...base, kind, sowing, density: 0, densityUnit: 'g_m2' } };
}

/** The area with a new purpose: a green manure is sown broadcast with a mixture. */
export function purposeChange(selected: PlanArea, purpose: AreaPurpose, sources: AreaSources): AreaEdit {
  if (purpose !== 'green_manure') {
    if (selected.kind !== 'broadcast' || selected.sowing.kind !== 'mixture') return { values: { purpose } };
    const plant = plantSnapshot(sources.catalogue, sources.catalogue?.plants[0]?.id ?? '');
    if (!plant) return { error: sources.t('editor.addCropForHarvest') };
    return { values: { purpose, sowing: { kind: 'crop', plant }, density: 0, densityUnit: 'g_m2' } };
  }
  const { id, name, xCm, yCm, widthCm, lengthCm, mulch } = selected;
  try {
    const existing = selected.kind === 'broadcast' && selected.sowing.kind === 'mixture' ? selected : undefined;
    return {
      area: {
        id,
        name,
        xCm,
        yCm,
        widthCm,
        lengthCm,
        mulch,
        purpose,
        kind: 'broadcast',
        sowing: existing?.sowing ?? mixtureSelection(sources),
        density: existing?.density ?? 0,
        densityUnit: 'g_m2',
      },
    };
  } catch (problem) {
    return { error: storageErrorText(problem as Error, sources.t) };
  }
}

/** A new area in free ground: rows of the first crop, or else the first green-manure mixture. */
export function newArea(areas: readonly PlanArea[], sources: AreaSources, loading: boolean): AreaEdit {
  const { catalogue, mixtures, bed, t } = sources;
  if (areas.length >= MAX_AREAS) return null;
  const position = freeArea(bed, areas);
  if (!position) return { error: t('editor.noAreaSpace') };
  const base = { ...position, id: crypto.randomUUID(), name: '', purpose: 'crop' as const, mulch: [] };
  const plant = plantSnapshot(catalogue, catalogue?.plants[0]?.id ?? '');
  if (plant) return { area: singleRowArea(base, plant, bed) };
  if (!mixtures[0] || !catalogue)
    return { error: loading ? t('editor.loadingReferences') : t('editor.addReferenceForArea') };
  try {
    return {
      area: {
        ...base,
        purpose: 'green_manure',
        kind: 'broadcast',
        sowing: { kind: 'mixture', mixture: snapshotSeedMixture(mixtures[0], catalogue) },
        density: 0,
        densityUnit: 'g_m2',
      },
    };
  } catch (problem) {
    return { error: storageErrorText(problem as Error, t) };
  }
}

/**
 * What a suggestion does to its area. In a mixed row pattern it swaps one crop, and only on the
 * plan it was made for; elsewhere it rebuilds the area around the suggested crop or mixture.
 */
export function suggestionChange(
  plan: BedAreaPlan,
  target: PlanArea,
  { suggestion, componentId }: { suggestion: PlantingSuggestion; componentId: string | null },
  sources: AreaSources,
): AreaEdit {
  const action = suggestion.action;
  if (target.kind === 'rows' && target.pattern.kind !== 'single')
    return patternSwap(plan, target, { action, componentId }, sources);
  if (action?.componentId) return { error: sources.t('suggestions.staleComponent') };
  if (!action) return null;
  const base = {
    id: target.id,
    name: target.name,
    xCm: target.xCm,
    yCm: target.yCm,
    widthCm: target.widthCm,
    lengthCm: target.lengthCm,
    mulch: target.mulch,
    ...(target.groundWork ? { groundWork: target.groundWork } : {}),
  };
  if (action.purpose === 'green_manure') return manureArea(base, action.selectionKey, sources);
  const plant = plantSnapshot(sources.catalogue, action.selectionKey);
  return plant ? { area: cropArea(base, target, plant, sources.bed) } : null;
}

// A picked mixture fits only a broadcast green manure.
function mixtureChoice(selected: PlanArea, key: string, { catalogue, mixtures, t }: AreaSources): AreaEdit {
  if (selected.kind !== 'broadcast' || selected.purpose !== 'green_manure') return null;
  const mixture = mixtures.find((item) => item.id === key.slice(8));
  if (!mixture || !catalogue) return null;
  try {
    return {
      values: {
        sowing: { kind: 'mixture', mixture: snapshotSeedMixture(mixture, catalogue) },
        densityUnit: 'g_m2',
        density: selected.density,
      },
    };
  } catch (problem) {
    return { error: storageErrorText(problem as Error, t) };
  }
}

// The crop an area keeps when its kind changes: the retained or first crop of its rows, its
// broadcast crop, or else the first crop of the catalogue.
function keptPlant(selected: PlanArea, retainedId: string | undefined, catalogue: Catalogue | null) {
  if (selected.kind === 'rows') {
    const components = patternComponents(selected.pattern);
    return (components.find((entry) => entry.id === retainedId) ?? components[0]).plant;
  }
  if (selected.kind === 'broadcast' && selected.sowing.kind === 'crop') return selected.sowing.plant;
  return plantSnapshot(catalogue, catalogue?.plants[0]?.id ?? '');
}

// Rows of one crop at its own spacing, across the bed's default direction.
function singleRowArea(base: AreaShape & { readonly purpose: AreaPurpose }, plant: PlantSnapshot, bed: Bed): PlanArea {
  return {
    ...base,
    kind: 'rows',
    rowSpacingCm: plant.rowSpacingCm ?? FALLBACK_ROW_SPACING_CM,
    rowDirection: defaultRowDirection(bed),
    rowCount: DEFAULT_AREA_ROWS,
    pattern: { kind: 'single', plant, plantSpacingCm: plant.plantSpacingCm ?? 0 },
  };
}

function mixtureSelection({ mixtures, catalogue }: AreaSources): SeedSelection {
  return mixtures[0] && catalogue
    ? { kind: 'mixture' as const, mixture: snapshotSeedMixture(mixtures[0], catalogue) }
    : emptyMixtureSelection();
}

// A crop swap inside a mixed pattern, refused when the suggestion was made for another plan.
function patternSwap(
  plan: BedAreaPlan,
  target: PlanArea,
  { action, componentId }: { action: PlantingSuggestion['action']; componentId: string | null },
  { catalogue, bed, t }: AreaSources,
): AreaEdit {
  const stale = { error: t('suggestions.staleComponent') };
  if (
    !action ||
    action.purpose !== 'crop' ||
    !action.componentId ||
    action.componentId !== componentId ||
    action.planKey !== JSON.stringify(plan)
  )
    return stale;
  const plant = plantSnapshot(catalogue, action.selectionKey);
  if (!plant) return stale;
  const replacement = replacePatternCrop(plan, bed, { areaId: target.id, componentId: action.componentId, plant });
  if (replacement.issue) return { error: t(replacement.issue) };
  return { plan: replacement.plan };
}

function manureArea(base: AreaShape, selectionKey: SuggestionAction['selectionKey'], sources: AreaSources): AreaEdit {
  const { mixtures, catalogue, t } = sources;
  const mixture = mixtures.find((m) => `mixture:${m.id}` === selectionKey);
  if (!mixture || !catalogue) return null;
  try {
    return {
      area: {
        ...base,
        kind: 'broadcast',
        purpose: 'green_manure',
        sowing: { kind: 'mixture', mixture: snapshotSeedMixture(mixture, catalogue) },
        density: 0,
        densityUnit: 'g_m2',
      },
    };
  } catch (problem) {
    return { error: storageErrorText(problem as Error, t) };
  }
}

// The suggested crop broadcast in a broadcast area, or in rows that keep the area's row settings.
function cropArea(base: AreaShape, target: PlanArea, plant: PlantSnapshot, bed: Bed): PlanArea {
  if (target.kind === 'broadcast')
    return {
      ...base,
      kind: 'broadcast',
      purpose: 'crop',
      sowing: { kind: 'crop', plant },
      density: target.sowing.kind === 'crop' ? target.density : 0,
      densityUnit: 'g_m2',
    };
  const row = {
    ...base,
    kind: 'rows' as const,
    purpose: 'crop' as const,
    rowSpacingCm: plant.rowSpacingCm ?? (target.kind === 'rows' ? target.rowSpacingCm : FALLBACK_ROW_SPACING_CM),
    rowDirection: target.kind === 'rows' ? target.rowDirection : defaultRowDirection(bed),
    rowCount: target.kind === 'rows' ? target.rowCount : DEFAULT_AREA_ROWS,
    ...(target.kind === 'rows' && target.clearancesCm !== undefined ? { clearancesCm: target.clearancesCm } : {}),
  };
  return {
    ...row,
    rowDirection: row.rowDirection ?? defaultRowDirection(bed),
    rowCount: row.rowCount ?? null,
    pattern: { kind: 'single', plant, plantSpacingCm: plant.plantSpacingCm ?? 0 },
  };
}
