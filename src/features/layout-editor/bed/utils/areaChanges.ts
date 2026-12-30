/*
 * How the bed editor changes one area: a crop or mixture picked from the catalogue, a new kind or
 * purpose, a new area, or a suggestion applied. Each returns what to change, or why it cannot.
 * See docs/areas.md, "Editor".
 */

import { replacePatternCrop } from '@/domain/advice/patternReplacement';
import type { PlantingSuggestion } from '@/domain/advice/suggestionCandidates';
import type { PlantCatalogue } from '@/domain/catalogue/catalogue';
import type { SeedMixture, SeedMixtureSnapshot } from '@/domain/catalogue/seedMixture';
import { snapshotSeedMixture } from '@/domain/catalogue/seedMixture';
import type { AreaKind, AreaPurpose, AreaPlan, PlanArea, SeedSelection } from '@/domain/layout/areaPlan';
import { emptyMixtureSelection } from '@/domain/layout/areaPlan';
import { DEFAULT_AREA_ROWS, defaultRowDirection, rowSpacingFor } from '@/domain/layout/areaRows';
import type { Bed } from '@/domain/layout/bed';
import type { CropSnapshot } from '@/domain/layout/cropSnapshot';
import { snapshotCrop } from '@/domain/layout/cropSnapshot';
import { newAreaRectangle } from '@/domain/layout/newAreaRectangle';
import { parsePickerKey, snapshotFromPickerKey } from '@/domain/layout/pickerKey';
import { patternComponents } from '@/domain/layout/rowPattern';
import type { Message } from '@/shared/i18n/i18n';

/** The catalogue and bed an area change draws on. */
export type AreaSources = {
  readonly catalogue: PlantCatalogue | null;
  readonly mixtures: readonly SeedMixture[];
  readonly bed: Bed;
};

/** What a change does: new values for the area, a new area, a new plan, why it cannot, or nothing. */
export type AreaEdit =
  | { readonly values: Partial<PlanArea> }
  | { readonly area: PlanArea }
  | { readonly plan: AreaPlan }
  | { readonly error: Message }
  | null;

/** A new kind for an area, with its purpose and the crop of a mixed pattern to keep. */
export type KindChoice = { readonly kind: AreaKind; readonly purpose: AreaPurpose; readonly keptComponentId?: string };

// The fields every kind of area keeps when it is rebuilt.
type AreaShape = Pick<PlanArea, 'id' | 'name' | 'xCm' | 'yCm' | 'widthCm' | 'lengthCm' | 'mulch' | 'mulchByLayer'>;

type SuggestionAction = NonNullable<PlantingSuggestion['action']>;

/** The values a picked crop gives the selected area, or nothing when the area takes no crop. */
export function cropChoice(selected: PlanArea, crop: CropSnapshot): AreaEdit {
  if (selected.purpose === 'green_manure') return null;
  if (selected.kind === 'broadcast')
    return {
      values: {
        sowing: { kind: 'crop', crop },
        ...(selected.sowing.kind === 'mixture' ? { density: 0, densityUnit: 'g_m2' as const } : {}),
      },
    };
  if (selected.kind !== 'rows' || selected.pattern.kind !== 'single') return null;
  return {
    values: {
      pattern: { kind: 'single', crop, plantSpacingCm: crop.plantSpacingCm ?? 0 },
      rowSpacingCm: rowSpacingFor(crop, selected),
    },
  };
}

/** The values a picked seed mixture gives the selected area: only a broadcast green manure takes one. */
export function mixtureChoice(selected: PlanArea, id: string, sources: AreaSources): AreaEdit {
  if (selected.kind !== 'broadcast' || selected.purpose !== 'green_manure') return null;
  const mixture = sources.mixtures.find((item) => item.id === id);
  if (!mixture) return null;
  return mixtureEdit(mixture, sources, (snapshot) => ({
    values: { sowing: { kind: 'mixture', mixture: snapshot }, densityUnit: 'g_m2', density: selected.density },
  }));
}

/** The area rebuilt with a new kind and purpose, keeping its crop where it has one. */
export function kindChange(
  selected: PlanArea,
  { kind, purpose, keptComponentId }: KindChoice,
  sources: AreaSources,
): AreaEdit {
  if (selected.kind === kind && selected.purpose === purpose) return null;
  if (kind === 'rows' && purpose !== 'crop') return null;
  const base = { ...areaBase(selected), purpose };
  const crop = keptCrop(selected, keptComponentId, sources.catalogue);
  if (kind === 'rows')
    return crop ? { area: singleRowArea(base, crop, sources.bed) } : { error: { key: 'editor.addCropForRows' } };
  if (!crop) return { error: { key: 'editor.addCropForBroadcast' } };
  const sowing: SeedSelection = { kind: 'crop', crop };
  return { area: { ...base, kind, sowing, density: 0, densityUnit: 'g_m2' } };
}

/** The area with a new purpose: a green manure is sown broadcast with a mixture. */
export function purposeChange(selected: PlanArea, purpose: AreaPurpose, sources: AreaSources): AreaEdit {
  if (purpose !== 'green_manure') {
    if (selected.kind !== 'broadcast' || selected.sowing.kind !== 'mixture') return { values: { purpose } };
    const crop = firstCrop(sources.catalogue);
    if (!crop) return { error: { key: 'editor.addCropForHarvest' } };
    return { values: { purpose, sowing: { kind: 'crop', crop }, density: 0, densityUnit: 'g_m2' } };
  }
  const manure = (sowing: SeedSelection, density: number): AreaEdit => ({
    area: { ...areaBase(selected), purpose, kind: 'broadcast', sowing, density, densityUnit: 'g_m2' },
  });
  if (selected.kind === 'broadcast' && selected.sowing.kind === 'mixture')
    return manure(selected.sowing, selected.density);
  const first = sources.mixtures[0];
  if (!first || !sources.catalogue) return manure(emptyMixtureSelection(), 0);
  return mixtureEdit(first, sources, (mixture) => manure({ kind: 'mixture', mixture }, 0));
}

/** A new area in free ground: rows of the first crop, or else the first green-manure mixture. */
export function newArea(areas: readonly PlanArea[], sources: AreaSources, loading: boolean): AreaEdit {
  const { catalogue, mixtures, bed } = sources;
  const position = newAreaRectangle(bed, areas);
  if (!position) return { error: { key: 'editor.noAreaSpace' } };
  const base = { ...position, id: crypto.randomUUID(), name: '', purpose: 'crop' as const, mulch: [] };
  const crop = firstCrop(catalogue);
  if (crop) return { area: singleRowArea(base, crop, bed) };
  if (!mixtures[0] || !catalogue)
    return { error: { key: loading ? 'editor.loadingReferences' : 'editor.addReferenceForArea' } };
  return mixtureEdit(mixtures[0], sources, (mixture) => ({
    area: {
      ...base,
      purpose: 'green_manure',
      kind: 'broadcast',
      sowing: { kind: 'mixture', mixture },
      density: 0,
      densityUnit: 'g_m2',
    },
  }));
}

/**
 * What a suggestion does to its area. In a mixed row pattern it swaps one crop, and only on the
 * plan it was made for; elsewhere it rebuilds the area around the suggested crop or mixture.
 */
export function suggestionChange(
  plan: AreaPlan,
  target: PlanArea,
  { suggestion, componentId }: { suggestion: PlantingSuggestion; componentId: string | null },
  sources: AreaSources,
): AreaEdit {
  const action = suggestion.action;
  if (target.kind === 'rows' && target.pattern.kind !== 'single')
    return patternSwap(plan, target, { action, componentId }, sources);
  if (action?.componentId) return { error: { key: 'suggestions.staleComponent' } };
  if (!action) return null;
  const base = areaBase(target);
  if (action.purpose === 'green_manure') return manureArea(base, action.selectionKey, sources);
  const crop = snapshotFromPickerKey(action.selectionKey, sources.catalogue);
  if (!crop) return null;
  const scattered = action.sowing ? action.sowing === 'broadcast' : target.kind === 'broadcast';
  return { area: scattered ? scatteredArea(base, target, crop) : rowsArea(base, target, crop, sources.bed) };
}

// An area's own place, size, name and mulch, which every rebuild keeps.
function areaBase({ id, name, xCm, yCm, widthCm, lengthCm, mulch, mulchByLayer }: PlanArea): AreaShape {
  return { id, name, xCm, yCm, widthCm, lengthCm, mulch, ...(mulchByLayer && { mulchByLayer }) };
}

// The edit a seed mixture makes once put together from the catalogue, or why it cannot be.
function mixtureEdit(
  mixture: SeedMixture,
  { catalogue }: AreaSources,
  edit: (snapshot: SeedMixtureSnapshot) => AreaEdit,
): AreaEdit {
  if (!catalogue) return null;
  const result = snapshotSeedMixture(mixture, catalogue);
  return 'error' in result ? { error: result.error } : edit(result.mixture);
}

// The catalogue's first crop: what a new area, or one that turns to a harvest crop, starts with.
function firstCrop(catalogue: PlantCatalogue | null): CropSnapshot | undefined {
  const crop = catalogue?.crops[0];
  return crop && catalogue ? snapshotCrop(crop, catalogue) : undefined;
}

// The crop an area keeps when its kind changes: the kept or first crop of its rows, its
// broadcast crop, or else the first crop of the catalogue.
function keptCrop(selected: PlanArea, keptComponentId: string | undefined, catalogue: PlantCatalogue | null) {
  if (selected.kind === 'rows') {
    const components = patternComponents(selected.pattern);
    return (components.find((component) => component.id === keptComponentId) ?? components[0]).crop;
  }
  if (selected.kind === 'broadcast' && selected.sowing.kind === 'crop') return selected.sowing.crop;
  return firstCrop(catalogue);
}

// Rows of one crop at its own spacing, across the bed's default direction.
function singleRowArea(base: AreaShape & { readonly purpose: AreaPurpose }, crop: CropSnapshot, bed: Bed): PlanArea {
  return {
    ...base,
    kind: 'rows',
    rowSpacingCm: rowSpacingFor(crop, undefined),
    rowDirection: defaultRowDirection(bed),
    rowCount: DEFAULT_AREA_ROWS,
    pattern: { kind: 'single', crop, plantSpacingCm: crop.plantSpacingCm ?? 0 },
  };
}

// A crop swap inside a mixed pattern, refused when the suggestion was made for another plan.
function patternSwap(
  plan: AreaPlan,
  target: PlanArea,
  { action, componentId }: { action: PlantingSuggestion['action']; componentId: string | null },
  { catalogue, bed }: AreaSources,
): AreaEdit {
  const stale: AreaEdit = { error: { key: 'suggestions.staleComponent' } };
  // The suggestion carries the plan it was made for as its JSON text (`planKey`, suggestionEngine.ts),
  // so the plan now is compared as text too.
  if (
    !action ||
    action.purpose !== 'crop' ||
    !action.componentId ||
    action.componentId !== componentId ||
    action.planKey !== JSON.stringify(plan)
  )
    return stale;
  const crop = snapshotFromPickerKey(action.selectionKey, catalogue);
  if (!crop) return stale;
  const replacement = replacePatternCrop(plan, bed, {
    areaId: target.id,
    componentId: action.componentId,
    crop,
  });
  if (replacement.issue) return { error: { key: replacement.issue } };
  return { plan: replacement.plan };
}

function manureArea(base: AreaShape, selectionKey: SuggestionAction['selectionKey'], sources: AreaSources): AreaEdit {
  const pick = parsePickerKey(selectionKey);
  const mixture = pick.kind === 'mixture' ? sources.mixtures.find((item) => item.id === pick.id) : undefined;
  if (!mixture) return null;
  return mixtureEdit(mixture, sources, (snapshot) => ({
    area: {
      ...base,
      kind: 'broadcast',
      purpose: 'green_manure',
      sowing: { kind: 'mixture', mixture: snapshot },
      density: 0,
      densityUnit: 'g_m2',
    },
  }));
}

// The suggested crop broadcast, at the density of the crop scattered there before if there was one.
function scatteredArea(base: AreaShape, target: PlanArea, crop: CropSnapshot): PlanArea {
  return {
    ...base,
    kind: 'broadcast',
    purpose: 'crop',
    sowing: { kind: 'crop', crop },
    density: target.kind === 'broadcast' && target.sowing.kind === 'crop' ? target.density : 0,
    densityUnit: 'g_m2',
  };
}

// The suggested crop in rows that keep the area's row settings.
function rowsArea(base: AreaShape, target: PlanArea, crop: CropSnapshot, bed: Bed): PlanArea {
  return {
    ...base,
    kind: 'rows',
    purpose: 'crop',
    rowSpacingCm: rowSpacingFor(crop, target),
    rowDirection: target.kind === 'rows' ? target.rowDirection : defaultRowDirection(bed),
    rowCount: target.kind === 'rows' ? target.rowCount : DEFAULT_AREA_ROWS,
    ...(target.kind === 'rows' && target.maxPlants !== undefined ? { maxPlants: target.maxPlants } : {}),
    ...(target.kind === 'rows' && target.succession !== undefined ? { succession: target.succession } : {}),
    ...(target.kind === 'rows' && target.clearancesCm !== undefined ? { clearancesCm: target.clearancesCm } : {}),
    pattern: { kind: 'single', crop, plantSpacingCm: crop.plantSpacingCm ?? 0 },
  };
}
