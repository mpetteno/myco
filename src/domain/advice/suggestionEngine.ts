/*
 * Crop ideas for an area: every crop, variety and seed mixture of the catalogue weighed against
 * the regional calendar, what grew on the same ground, the neighbours and the room there is,
 * then ranked. Missing history or calendar data reads as unknown, never as a point in favour.
 * See docs/suggestions.md, "Choosing plants and green manure".
 */

import { monthNumberOf } from '@/domain/calendar/days';
import { monthInWindow } from '@/domain/catalogue/calendarMonths';
import type { Catalogue } from '@/domain/catalogue/catalogue';
import { regionalCalendar } from '@/domain/catalogue/plantingCalendar';
import { effectiveCalendar, effectiveGuidance } from '@/domain/catalogue/referenceModel';
import type { ReferenceData } from '@/domain/catalogue/referenceModel';
import type { SeedMixture } from '@/domain/catalogue/seedMixture';
import type { GardenLocation } from '@/domain/gardens/gardenLocation';
import type { BedAreaPlan } from '@/domain/layout/areaPlan';
import type { Bed, BedBounds } from '@/domain/layout/bed';
import type { PatternPreview } from '@/domain/layout/patternGeometry';
import { previewAreaPlan } from '@/domain/layout/patternGeometry';
import { plantLabel } from '@/domain/layout/plantingPlan';
import type { PlantSnapshot } from '@/domain/layout/plantingPlan';
import type { RowComponent } from '@/domain/layout/rowPattern';
import { FULL_PERCENT } from '@/shared/units/percent';

import type { GroundObservation } from './groundHistory';
import { areaPlants, groundArea, intersection, precedingCrops, subtract } from './groundHistory';
import { addPatternWarnings, evaluatePlants } from './suggestionReasons';
import type { PrecedingEvidence, SuggestionReason, SuggestionScope } from './suggestionReasons';

export { monthInWindow } from '@/domain/catalogue/calendarMonths';
export { rotationAdvice } from '@/domain/catalogue/rotationRules';
export type { SuggestionReason } from './suggestionReasons';
export type { PlantingSuggestion } from './suggestionCandidates';
import { cropCandidates, mixtureCandidates, sortCandidates } from './suggestionCandidates';
import type { PlantingSuggestion } from './suggestionCandidates';

export type CareReference = {
  readonly plant: PlantSnapshot;
  readonly guidance: Readonly<Record<string, unknown>>;
  readonly reasons: readonly SuggestionReason[];
};

export type SuggestionInput = {
  readonly bed: Bed;
  readonly plan: BedAreaPlan;
  readonly selectedId: string | null;
  readonly componentId?: string | null;
  readonly date: string;
  readonly location?: GardenLocation;
  readonly catalogue: Catalogue;
  readonly references: ReferenceData | null;
  readonly mixtures: readonly SeedMixture[];
  readonly history: readonly GroundObservation[] | null;
};

export type SuggestionResult = {
  readonly candidates: readonly PlantingSuggestion[];
  readonly current: PlantingSuggestion | null;
  readonly care: readonly CareReference[];
  readonly notices: readonly SuggestionReason[];
  readonly cover: boolean;
};

export function suggest(input: SuggestionInput): SuggestionResult {
  const scope = suggestionScope(input);
  const { selected, mixed, component, references, history, preceding } = scope;
  const candidates =
    selected && (!mixed || component)
      ? [...cropCandidates(scope, selected), ...mixtureCandidates(scope, selected, mixed ? [] : input.mixtures)]
      : [];
  const uncertainGround = !history || !!preceding?.unknownArea;
  sortCandidates(candidates, uncertainGround);
  const selectedPlants = shownPlants(scope);
  const care = references ? careReferences(references, scope, selected ? areaPlants(selected) : selectedPlants) : [];
  const current =
    selected && selectedPlants.length
      ? {
          id: 'current',
          category: selected.purpose === 'green_manure' ? ('green_manure' as const) : ('planting' as const),
          label: selectedPlants.map(plantLabel).join(', '),
          plants: selectedPlants,
          areaId: selected.id,
          ...evaluatePlants(scope, selectedPlants, { mixture: selected.purpose === 'green_manure' }),
        }
      : null;
  if (current && mixed) {
    addPatternWarnings(current.reasons, scope.patternPreview, { areaId: selected?.id, componentId: component?.id });
  }
  return { candidates, current, care, notices: scopeNotices(input, scope), cover: needsCover(scope) };
}

function suggestionScope(input: SuggestionInput): SuggestionScope {
  const { bed, plan, catalogue, references, location, date, history } = input;
  const selected = plan.areas.find((area) => area.id === input.selectedId);
  const mixedPattern = selected?.kind === 'rows' && selected.pattern.kind !== 'single' ? selected.pattern : undefined;
  const mixed = !!mixedPattern;
  const component = mixedPattern ? patternComponent(mixedPattern.entries, input.componentId) : undefined;
  const patternPreview = mixed ? previewAreaPlan(plan, bed) : undefined;
  const target = mixed
    ? componentRegions(bed, patternPreview, { areaId: selected?.id, componentId: component?.id })
    : [selected ? { ...selected, xCm: bed.xCm + selected.xCm, yCm: bed.yCm + selected.yCm } : bed];
  return {
    bed,
    plan,
    catalogue,
    references,
    profileId: regionalCalendar(references, location)?.id,
    month: monthNumberOf(date),
    date,
    history,
    selected,
    mixed,
    component,
    patternPreview,
    planKey: mixed ? JSON.stringify(plan) : undefined,
    target,
    preceding: history && target.length ? precedingEvidence(history, target) : null,
    recordedNeighbors: neighbourPlants(history ?? [], bed, target),
  };
}

// The pattern entry the advice is for: the one asked for, or else the first.
function patternComponent(entries: readonly RowComponent[], componentId: string | null | undefined) {
  return componentId ? entries.find((entry) => entry.id === componentId) : entries[0];
}

// Where one crop of a row pattern grows, in garden coordinates.
function componentRegions(
  bed: Bed,
  preview: PatternPreview | undefined,
  { areaId, componentId }: { areaId: string | undefined; componentId: string | undefined },
): BedBounds[] {
  return (preview?.regions ?? [])
    .filter((region) => region.areaId === areaId && region.componentId === componentId)
    .map((region) => ({ ...region, xCm: bed.xCm + region.xCm, yCm: bed.yCm + region.yCm }));
}

function precedingEvidence(history: readonly GroundObservation[], target: readonly BedBounds[]): PrecedingEvidence {
  const crops = new Map<GroundObservation, number>();
  let unknownArea = 0;
  for (const region of target) {
    const evidence = precedingCrops(history, region);
    unknownArea += evidence.unknownArea;
    for (const { observation, overlap } of evidence.crops)
      crops.set(observation, (crops.get(observation) ?? 0) + overlap);
  }
  return { unknownArea, crops: [...crops].map(([observation, overlap]) => ({ observation, overlap })) };
}

// Crops still recorded on the part of the bed outside the target.
function neighbourPlants(
  history: readonly GroundObservation[],
  bed: Bed,
  target: readonly BedBounds[],
): PlantSnapshot[] {
  const neighboringGround = target.reduce<readonly BedBounds[]>(
    (parts, region) => parts.flatMap((part) => subtract(part, region)),
    [bed],
  );
  return history
    .filter(
      (observation) => !observation.endedAt && neighboringGround.some((region) => intersection(observation, region)),
    )
    .map((observation) => observation.plant);
}

function scopeNotices(input: SuggestionInput, scope: SuggestionScope): SuggestionReason[] {
  const { mixed, component, patternPreview, preceding } = scope;
  const notices: SuggestionReason[] = [];
  if (!input.location) notices.push({ code: 'suggestions.regionMissing' });
  else if (input.references && !scope.profileId) notices.push({ code: 'suggestions.calendarMissing' });
  if (mixed && patternPreview?.error) notices.push({ code: 'suggestions.patternIncomplete' });
  if (mixed && !component) notices.push({ code: 'suggestions.componentMissing' });
  if (preceding?.unknownArea) notices.push({ code: 'suggestions.partialHistory' });
  const targetSurface = scope.target.reduce((sum, region) => sum + groundArea(region), 0);
  for (const { observation, overlap } of preceding?.crops ?? []) {
    notices.push({
      code: mixed ? 'suggestions.componentHistoryEvidence' : 'suggestions.historyEvidence',
      plant: observation.plant,
      values: {
        plant: plantLabel(observation.plant),
        date: observation.lastDate,
        percent: Math.round((overlap / targetSurface) * FULL_PERCENT),
      },
      sourceIds: [observation.eventId],
    });
    if (!observation.endedAt)
      notices.push({
        code: 'suggestions.ongoing',
        plant: observation.plant,
        values: { plant: plantLabel(observation.plant) },
        sourceIds: [observation.eventId],
      });
  }
  return notices;
}

// The crops the advice describes as grown now: the chosen pattern crop, the area's or the bed's.
function shownPlants({ mixed, component, selected, plan }: SuggestionScope): readonly PlantSnapshot[] {
  if (mixed) return component?.plant.id ? [component.plant] : [];
  return selected ? areaPlants(selected) : plan.areas.flatMap(areaPlants);
}

function careReferences(
  references: ReferenceData,
  { profileId, month }: SuggestionScope,
  plants: readonly PlantSnapshot[],
): CareReference[] {
  const unique = [...new Map(plants.map((plant) => [`${plant.id}:${plant.cultivarId ?? ''}`, plant])).values()];
  return unique.map((plant) => {
    const entries = profileId ? effectiveCalendar(references, plant.id, profileId, plant.cultivarId) : [];
    const reasons: SuggestionReason[] = [];
    const harvestNow = entries.some(
      (entry) =>
        entry.activity === 'harvest' &&
        references.calendar_windows.some(
          (window) =>
            window.calendar_entry_id === entry.id && monthInWindow(month, window.start_month, window.end_month),
        ),
    );
    if (harvestNow) reasons.push({ code: 'suggestions.harvest' });
    const depths = references.plant_depths.filter(
      (depth) => depth.plant_type_id === plant.id && (!depth.cultivar_id || depth.cultivar_id === plant.cultivarId),
    );
    // A cultivar's own depth replaces the crop's for the same planting method.
    const shown = depths.filter(
      (depth) =>
        depth.cultivar_id ||
        !depths.some((other) => other.cultivar_id && other.planting_method === depth.planting_method),
    );
    for (const depth of shown)
      reasons.push({
        code: 'suggestions.depth',
        values: { method: depth.planting_method, depth: depth.depth_cm, notes: depth.notes },
        sourceIds: [depth.id],
      });
    return { plant, guidance: effectiveGuidance(references, plant.id, plant.cultivarId), reasons };
  });
}

// Whether the selected area, or else the bed, has ground left without mulch or green manure.
function needsCover({ selected, plan, bed }: SuggestionScope): boolean {
  if (selected) return selected.mulch.length === 0 && selected.purpose !== 'green_manure';
  const assigned = plan.areas.reduce((sum, area) => sum + groundArea(area), 0);
  return assigned < groundArea(bed) || plan.areas.some((area) => !area.mulch.length && area.purpose !== 'green_manure');
}
