import type { GroundWork } from '../ground-work/groundWork';
import { english } from '../../shared/i18n/i18n';
import type { Translator } from '../../shared/i18n/i18n';
import type { Bed, BedBounds } from '../beds/bed';
import { bedsOverlap } from '../beds/bed';
import type { GardenDimensions } from '../garden/garden';
import type { BedPlantingPlan, PlantingArea, PlantSnapshot } from '../planting/plantingPlan';
import { editablePlantingPlan, plantLabel, validatePlantingPlan } from '../planting/plantingPlan';
import { previewPlanting } from '../planting/plantingGeometry';
import type { BedMulchPlan, MulchLayer } from '../mulch/mulchPlan';
import { validateMulchPlan } from '../mulch/mulchPlan';
import type { SeedMixtureSnapshot } from '../seed-mixtures/seedMixture';
import { resizeAreas } from './resizeAreas';
import type { PatternRowArea } from './areaPlanV6';
import { validateAreaPlanV6 } from '../planting/patternGeometry';
import { patternComponents, plantedPatternComponents } from '../planting/rowPattern';

export const MAX_AREAS = 12;
export type AreaKind = 'rows' | 'broadcast';
export type AreaPurpose = 'crop' | 'green_manure';
export type SeedSelection = { kind: 'crop'; plant: PlantSnapshot } | { kind: 'mixture'; mixture: SeedMixtureSnapshot };
type AreaBase = BedBounds & { id: string; name: string; purpose: AreaPurpose; mulch: MulchLayer[]; groundWork?: GroundWork[] };
export type RowArea = AreaBase & Omit<PlantingArea, 'pattern'> & { kind: 'rows' };
// seeds_m2 is retained only to read older saved plans/history. The editor uses g_m2.
export type BroadcastArea = AreaBase & { kind: 'broadcast'; sowing: SeedSelection; density: number; densityUnit: 'g_m2' | 'seeds_m2' };
// Retained for reading older snapshots; new area plans cannot create this kind.
export type UnplantedArea = AreaBase & { kind: 'unplanted'; prepared?: true };
export type LegacyPlanArea = RowArea | BroadcastArea | UnplantedArea;
export type PlanArea = LegacyPlanArea | PatternRowArea;
export type BedAreaPlan = { version: 1 | 2 | 3 | 4 | 5 | 6; respectAreaSpacing: boolean; areas: PlanArea[]; groundWork?: GroundWork[] };
export const emptyAreaPlan = (): BedAreaPlan => ({ version: 5, respectAreaSpacing: false, areas: [] });
// Display names always follow the most specific saved planting selection.
// The old name field remains in stored documents for backwards compatibility.
export function areaLabel(area: PlanArea, t: Translator = english): string {
  if (area.kind === 'rows') {
    if (area.occupiedPlantPositions?.length === 0) return t('editor.unplanted');
    if ('pattern' in area) {
      const names = plantedPatternComponents(area.pattern, area.pendingTransplantCropKeys, area.occupiedPlantPositions)
        .map(entry => entry.plant.cultivarName || entry.plant.name || t('editor.chooseCrop'));
      if (!names.length) return t('editor.unplanted');
      return area.pattern.kind === 'single' ? names[0] : `${t(area.pattern.kind === 'alternating' ? 'editor.alternatingRows' : area.pattern.kind === 'in-row' ? 'editor.alternatingPlants' : 'editor.savedSections')} · ${names.join(' → ')}`;
    }
    return area.plant.cultivarName || area.plant.name;
  }
  if (area.kind === 'broadcast') return area.sowing.kind === 'crop'
    ? area.sowing.plant.cultivarName || area.sowing.plant.name
    : area.sowing.mixture.name || t('editor.chooseMixture');
  return t('editor.unplanted');
}
export const seedLabel = (selection: SeedSelection, t: Translator = english) => selection.kind === 'crop' ? plantLabel(selection.plant) : selection.mixture.name || t('editor.chooseMixture');
export const emptyMixtureSelection = (): SeedSelection => ({ kind: 'mixture', mixture: { id: '', name: '', notes: '', version: 1, components: [] } });
export function rowPlan(plan: BedAreaPlan): BedPlantingPlan {
  return { version: plan.version === 6 ? 6 : 5, respectAreaSpacing: plan.version >= 5 ? false : plan.respectAreaSpacing, advice: [], areas: plan.areas.filter((area): area is RowArea | PatternRowArea => area.kind === 'rows').map(area => {
    const { kind, purpose, mulch, name, ...row } = area;
    if ('pattern' in row) {
      const first = patternComponents(row.pattern)[0];
      return { ...row, plant: first.plant, plantSpacingCm: first.plantSpacingCm };
    }
    return row;
  }) };
}
export function areaMulchPlan(plan: BedAreaPlan, label: (area: PlanArea) => string = areaLabel): BedMulchPlan {
  return { version: 1, areas: plan.areas.filter((area) => area.mulch.length > 0).map((area) => ({ id: area.id, name: label(area), xCm: area.xCm, yCm: area.yCm, widthCm: area.widthCm, lengthCm: area.lengthCm, layers: area.mulch })) };
}
export function areaPlanFromBed(bed: Bed): BedAreaPlan {
  if (bed.areaPlan) {
    if (bed.areaPlan.version === 6) return structuredClone(bed.areaPlan);
    const plan = structuredClone(bed.areaPlan);
    return { ...plan, version: 5, respectAreaSpacing: false, areas: plan.areas.map((area) => {
      if (area.kind === 'rows') return { ...area, purpose: 'crop' };
      if (area.kind === 'broadcast') {
        if (area.purpose === 'green_manure' && area.sowing.kind !== 'mixture') return { ...area, sowing: emptyMixtureSelection(), density: 0, densityUnit: 'g_m2' };
        // Seed counts cannot be converted into weight without seed-weight data.
        // Preserve the stored snapshot and require an explicit rate in grams.
        if (area.densityUnit !== 'g_m2') return { ...area, density: 0, densityUnit: 'g_m2' };
      }
      return area;
    }) };
  }
  const legacy = editablePlantingPlan(bed, bed.plantingPlan);
  const areas: PlanArea[] = legacy.areas.map((area) => ({ ...area, kind: 'rows', purpose: 'crop', name: '', mulch: [] }));
  // Legacy snapshots remain readable. Match existing covers, and retain standalone
  // covers as unplanted areas wherever their rectangles do not overlap a planting.
  for (const cover of bed.mulchPlan?.areas ?? []) {
    const same = areas.find((area) => ['xCm', 'yCm', 'widthCm', 'lengthCm'].every((key) => area[key as keyof BedBounds] === cover[key as keyof BedBounds]));
    if (same) same.mulch = structuredClone(cover.layers);
    else if (!areas.some((area) => bedsOverlap(area, cover))) areas.push({ id: cover.id, name: cover.name, kind: 'unplanted', purpose: 'crop', xCm: cover.xCm, yCm: cover.yCm, widthCm: cover.widthCm, lengthCm: cover.lengthCm, mulch: structuredClone(cover.layers) });
    else throw Error('This older layout has independent overlapping mulch areas. Clear its planting and mulch layout before editing.');
  }
  return { version: 5, respectAreaSpacing: false, areas };
}
export function savedRowPlan(bed: Bed) { return bed.areaPlan ? rowPlan(bed.areaPlan) : bed.plantingPlan; }
export function savedMulchPlan(bed: Bed, label?: (area: PlanArea) => string) { return bed.areaPlan ? areaMulchPlan(bed.areaPlan, label) : bed.mulchPlan; }
export function areasFit(plan: BedAreaPlan | undefined, bed: GardenDimensions) {
  return !plan || plan.areas.every((area) => area.xCm >= 0 && area.yCm >= 0 && area.xCm + area.widthCm <= bed.widthCm && area.yCm + area.lengthCm <= bed.lengthCm);
}
function validPlant(plant: PlantSnapshot, bed: GardenDimensions) {
  if (!plant || typeof plant !== 'object') return false;
  const area: PlantingArea = { id: 'reference', xCm: 0, yCm: 0, widthCm: Math.max(5, bed.widthCm), lengthCm: Math.max(5, bed.lengthCm), plant, plantSpacingCm: 5, rowSpacingCm: 5, rowDirection: 'length', rowCount: 1 };
  return !validatePlantingPlan({ version: 5, respectAreaSpacing: true, areas: [area], advice: [] }, bed);
}
export function validateAreaPlan(value: unknown, bed: GardenDimensions, t: Translator = english): string | null {
  if (!value || typeof value !== 'object') return t('planting.validation.invalidPlan');
  const plan = value as BedAreaPlan;
  if (plan.version === 6) return validateAreaPlanV6(value, bed, t);
  if (![1, 2, 3, 4, 5].includes(plan.version) || typeof plan.respectAreaSpacing !== 'boolean' || !Array.isArray(plan.areas) || plan.areas.length > MAX_AREAS) return t('planting.validation.areaLimit');
  if (plan.version >= 5 && plan.respectAreaSpacing !== false) return t('planting.validation.ownSpacing');
  const legacy = plan as BedAreaPlan & { areas: LegacyPlanArea[] };
  const ids = new Set<string>(), layerIds = new Set<string>();
  for (const area of legacy.areas) {
    if (area && 'pattern' in area) return t('planting.validation.format6Required');
    if (!area || typeof area.id !== 'string' || !area.id.trim() || area.id.length > 128 || ids.has(area.id) || typeof area.name !== 'string' || area.name.length > 100
      || !['crop', 'green_manure'].includes(area.purpose) || !['rows', 'broadcast', 'unplanted'].includes(area.kind)
      || ![area.xCm, area.yCm, area.widthCm, area.lengthCm].every((n) => Number.isSafeInteger(n) && n % 5 === 0) || area.xCm < 0 || area.yCm < 0 || area.widthCm < 5 || area.lengthCm < 5) return t('planting.validation.areaFields');
    if (plan.version >= 2 && area.kind === 'unplanted' && (area.prepared !== true || area.purpose !== 'crop')) return t('planting.validation.chooseMethod');
    if (plan.version >= 2 && area.kind === 'rows' && area.purpose !== 'crop') return t('planting.validation.rowsPurpose');
    if ('clearancesCm' in area && area.clearancesCm !== undefined && (plan.version !== 5 || area.kind !== 'rows')) return t('planting.validation.clearanceFormat');
    if (plan.version >= 3 && area.purpose === 'green_manure' && (area.kind !== 'broadcast' || area.sowing?.kind !== 'mixture' || !area.sowing.mixture.id)) return t('planting.validation.greenMixture');
    if (plan.version >= 4 && area.kind === 'broadcast') {
      if (area.purpose === 'crop' && (area.sowing?.kind !== 'crop' || !area.sowing.plant?.id)) return t('planting.validation.harvestCrop');
      if (area.densityUnit !== 'g_m2') return t('planting.validation.broadcastUnit');
    }
    if (plan.areas.some((other) => other && ids.has(other.id) && bedsOverlap(area, other))) return t('planting.validation.areaOverlap');
    if (!Array.isArray(area.mulch) || area.mulch.length > 8) return t('planting.validation.layerLimit');
    if (area.mulch.length) {
      const error = validateMulchPlan({ version: 1, areas: [{ id: area.id, name: area.name.trim() || 'Area', xCm: area.xCm, yCm: area.yCm, widthCm: area.widthCm, lengthCm: area.lengthCm, layers: area.mulch }] }, bed, t);
      if (error) return error;
      for (const layer of area.mulch) { if (layerIds.has(layer.id)) return t('planting.validation.layerIds'); layerIds.add(layer.id); }
    }
    if (area.kind === 'broadcast') {
      if (!Number.isFinite(area.density) || area.density <= 0 || area.density > 1000000 || !['g_m2', 'seeds_m2'].includes(area.densityUnit)) return t('planting.validation.density');
      if (area.sowing?.kind === 'crop') { if (!validPlant(area.sowing.plant, bed)) return t('planting.validation.broadcastCrop'); }
      else if (area.sowing?.kind === 'mixture') {
        const mixture = area.sowing.mixture;
        if (area.densityUnit !== 'g_m2') return t('planting.validation.mixtureUnit');
        if (!mixture || typeof mixture.id !== 'string' || !mixture.id.trim() || mixture.id.length > 128 || typeof mixture.name !== 'string' || !mixture.name.trim() || mixture.name.length > 100 || typeof mixture.notes !== 'string' || mixture.notes.length > 2000 || !Number.isSafeInteger(mixture.version) || mixture.version < 1 || !Array.isArray(mixture.components) || !mixture.components.length || mixture.components.length > 50) return t('planting.validation.invalidMixture');
        const components = new Set<string>();
        for (const component of mixture.components) {
          if (!component || !validPlant(component.plant, bed) || !Number.isFinite(component.percentage) || component.percentage <= 0 || component.percentage > 100) return t('planting.validation.invalidComponent');
          const key = `${component.plant.id}:${component.plant.cultivarId ?? ''}`;
          if (components.has(key)) return t('planting.validation.uniqueComponents');
          components.add(key);
        }
        if (Math.abs(mixture.components.reduce((sum, item) => sum + item.percentage, 0) - 100) > 0.000001) return t('planting.validation.percentages');
      } else return t('planting.validation.cropOrMixture');
    }
    ids.add(area.id);
  }
  if (!areasFit(plan, bed)) return t('planting.validation.areaInside');
  const rows = rowPlan(plan);
  if (rows.areas.length) {
    const preview = previewPlanting(rows, bed, undefined, t);
    if (preview.error) return preview.error;
    if (!preview.points.length) {
      const hadPositions = rows.areas.some(area => area.occupiedPlantPositions !== undefined) && previewPlanting({
        ...rows, areas: rows.areas.map(({ occupiedPlantPositions: _occupied, ...area }) => area),
      }, bed, undefined, t).points.length > 0;
      if (!hadPositions) return t('planting.validation.noRowPlants');
    }
  }
  return null;
}
export function sowingQuantity(area: BroadcastArea) {
  const total = area.density * area.widthCm * area.lengthCm / 10000;
  return { total: area.densityUnit === 'seeds_m2' ? Math.ceil(total) : total,
    components: area.sowing.kind === 'mixture' ? area.sowing.mixture.components.map((item) => ({ name: plantLabel(item.plant), grams: total * item.percentage / 100 })) : [] };
}
export function resizePlanAreas(plan: BedAreaPlan, id: string, bounds: BedBounds, bed: GardenDimensions) {
  const areas = resizeAreas(plan.areas, id, bounds, bed);
  if (!areas) return null;
  if (plan.version === 6) return validateAreaPlan({ ...plan, areas }, bed) ? null : areas;
  const projected = rowPlan({ ...plan, areas });
  if (!projected.areas.length) return areas;
  const preview = previewPlanting(projected, bed);
  return preview.error || preview.counts.some((item) => !item.plants) ? null : areas;
}
export function copyAreaPlan(plan: BedAreaPlan): BedAreaPlan {
  const copy = structuredClone(plan);
  copy.areas = copy.areas.map((area) => {
    if (area.kind === 'rows' && 'pattern' in area && area.pattern.kind !== 'single') for (const entry of area.pattern.entries) entry.id = crypto.randomUUID();
    return { ...area, id: crypto.randomUUID(), mulch: area.mulch.map(layer => ({ ...layer, id: crypto.randomUUID() })) };
  });
  return copy;
}
