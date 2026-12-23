/*
 * Crop ideas for an area: every crop, cultivar and seed mixture of the catalogue weighed against
 * the regional calendar, what grew on the same ground, the neighbours and the room there is,
 * then ranked. Missing history or calendar data reads as unknown, never as a point in favour.
 * See docs/suggestions.md, "Choosing plants and green manure".
 */

import type { PlantCatalogue } from '@/domain/catalogue/catalogue';
import { effectiveDepths, effectiveGuidance } from '@/domain/catalogue/cropGuidance';
import { cropCalendar, regionalCalendar } from '@/domain/catalogue/plantingCalendar';
import type { CareValues, ReferenceTablesWithCrops } from '@/domain/catalogue/referenceTables';
import type { SeedMixture } from '@/domain/catalogue/seedMixture';
import type { GardenLocation } from '@/domain/gardens/gardenLocation';
import type { AreaPlan } from '@/domain/layout/areaPlan';
import { cropLabel, cropSelectionKey } from '@/domain/layout/cropSnapshot';
import type { CropSnapshot } from '@/domain/layout/cropSnapshot';
import type { RectCm } from '@/domain/layout/geometry';
import { areaCm2, intersect, subtract } from '@/domain/layout/geometry';
import { previewPlan } from '@/domain/layout/planPreview';
import type { PlanPreview } from '@/domain/layout/planPreview';
import type { RowComponent } from '@/domain/layout/rowPattern';
import { monthNumberOf } from '@/shared/units/days';
import { FULL_PERCENT } from '@/shared/units/percent';

import type { GroundObservation } from './groundHistory';
import { areaCrops, precedingCrops } from './groundHistory';
import { cropCandidates, mixtureCandidates, sortCandidates } from './suggestionCandidates';
import type { PlantingSuggestion } from './suggestionCandidates';
import { addPatternWarnings, evaluateCrops } from './suggestionReasons';
import type { PrecedingEvidence, SuggestionReason, SuggestionScope } from './suggestionReasons';

export type CareReference = {
  readonly crop: CropSnapshot;
  readonly guidance: CareValues;
  readonly reasons: readonly SuggestionReason[];
};

export type SuggestionInput = {
  /** Where the bed is in the garden, and its size. */
  readonly bed: RectCm;
  readonly plan: AreaPlan;
  readonly selectedId: string | null;
  readonly componentId?: string | null;
  readonly date: string;
  readonly location?: GardenLocation;
  readonly catalogue: PlantCatalogue;
  readonly references: ReferenceTablesWithCrops | null;
  readonly mixtures: readonly SeedMixture[];
  readonly history: readonly GroundObservation[] | null;
};

/**
 * The notices of a piece of advice, by where a screen shows them: where the advice is for (the
 * region and its calendar), the ground (what grew there, and the notes on its rotation) and
 * the rest. Each group keeps the order the notices were found in.
 */
export type AdviceNotices = {
  readonly location: readonly SuggestionReason[];
  readonly ground: {
    readonly observations: readonly SuggestionReason[];
    readonly rotation: readonly SuggestionReason[];
  };
  readonly other: readonly SuggestionReason[];
};

export type SuggestionResult = {
  readonly candidates: readonly PlantingSuggestion[];
  readonly current: PlantingSuggestion | null;
  readonly care: readonly CareReference[];
  readonly notices: AdviceNotices;
  readonly cover: boolean;
};

export function suggest(input: SuggestionInput): SuggestionResult {
  const scope = suggestionScope(input);
  const { selected, mixed, component, references } = scope;
  const candidates =
    selected && (!mixed || component)
      ? [...cropCandidates(scope, selected), ...mixtureCandidates(scope, selected, mixed ? [] : input.mixtures)]
      : [];
  sortCandidates(candidates);
  const selectedCrops = shownCrops(scope);
  const care = references ? careReferences(references, scope, selected ? areaCrops(selected) : selectedCrops) : [];
  const current =
    selected && selectedCrops.length
      ? {
          id: 'current',
          category: selected.purpose === 'green_manure' ? ('green_manure' as const) : ('planting' as const),
          label: selectedCrops.map(cropLabel).join(', '),
          crops: selectedCrops,
          areaId: selected.id,
          ...evaluateCrops(scope, selectedCrops, { isMixture: selected.purpose === 'green_manure' }),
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
  const component = mixedPattern ? patternComponent(mixedPattern.components, input.componentId) : undefined;
  const patternPreview = mixed ? previewPlan(plan, bed) : undefined;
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
    recordedNeighbors: neighbourCrops(history ?? [], bed, target),
  };
}

// The pattern entry the advice is for: the one asked for, or else the first.
function patternComponent(entries: readonly RowComponent[], componentId: string | null | undefined) {
  return componentId ? entries.find((entry) => entry.id === componentId) : entries[0];
}

// Where one crop of a row pattern grows, in garden coordinates.
function componentRegions(
  bed: RectCm,
  preview: PlanPreview | undefined,
  { areaId, componentId }: { areaId: string | undefined; componentId: string | undefined },
): RectCm[] {
  return (preview?.areas.get(areaId ?? '')?.regions ?? [])
    .filter((region) => region.componentId === componentId)
    .map((region) => ({ ...region, xCm: bed.xCm + region.xCm, yCm: bed.yCm + region.yCm }));
}

function precedingEvidence(history: readonly GroundObservation[], target: readonly RectCm[]): PrecedingEvidence {
  const crops = new Map<GroundObservation, number>();
  let unknownAreaCm2 = 0;
  for (const region of target) {
    const evidence = precedingCrops(history, region);
    unknownAreaCm2 += evidence.unknownAreaCm2;
    for (const { observation, overlapCm2 } of evidence.crops)
      crops.set(observation, (crops.get(observation) ?? 0) + overlapCm2);
  }
  return { unknownAreaCm2, crops: [...crops].map(([observation, overlapCm2]) => ({ observation, overlapCm2 })) };
}

// Crops still recorded on the part of the bed outside the target.
function neighbourCrops(history: readonly GroundObservation[], bed: RectCm, target: readonly RectCm[]): CropSnapshot[] {
  const neighboringGround = target.reduce<readonly RectCm[]>(
    (parts, region) => parts.flatMap((part) => subtract(part, region)),
    [bed],
  );
  return history
    .filter((observation) => !observation.endedAt && neighboringGround.some((region) => intersect(observation, region)))
    .map((observation) => observation.crop);
}

function scopeNotices(input: SuggestionInput, scope: SuggestionScope): AdviceNotices {
  const { mixed, component, patternPreview, preceding } = scope;
  const location: SuggestionReason[] = [];
  if (!input.location) location.push({ code: 'suggestions.regionMissing' });
  else if (input.references && !scope.profileId) location.push({ code: 'suggestions.calendarMissing' });
  const other: SuggestionReason[] = [];
  if (mixed && patternPreview?.error) other.push({ code: 'suggestions.patternIncomplete' });
  if (mixed && !component) other.push({ code: 'suggestions.componentMissing' });
  const observations: SuggestionReason[] = [],
    rotation: SuggestionReason[] = [];
  if (preceding?.unknownAreaCm2) rotation.push({ code: 'suggestions.partialHistory' });
  const targetSurface = scope.target.reduce((sum, region) => sum + areaCm2(region), 0);
  for (const { observation, overlapCm2 } of preceding?.crops ?? []) {
    observations.push({
      code: mixed ? 'suggestions.componentHistoryEvidence' : 'suggestions.historyEvidence',
      crop: observation.crop,
      values: {
        crop: cropLabel(observation.crop),
        date: observation.lastDate,
        percent: Math.round((overlapCm2 / targetSurface) * FULL_PERCENT),
      },
      sourceIds: [observation.recordId],
    });
    if (!observation.endedAt)
      rotation.push({
        code: 'suggestions.ongoing',
        crop: observation.crop,
        values: { crop: cropLabel(observation.crop) },
        sourceIds: [observation.recordId],
      });
  }
  return { location, ground: { observations, rotation }, other };
}

// The crops the advice describes as grown now: the chosen pattern crop, the area's or the bed's.
function shownCrops({ mixed, component, selected, plan }: SuggestionScope): readonly CropSnapshot[] {
  if (mixed) return component?.crop.id ? [component.crop] : [];
  return selected ? areaCrops(selected) : plan.areas.flatMap(areaCrops);
}

function careReferences(
  references: ReferenceTablesWithCrops,
  { profileId, month }: SuggestionScope,
  crops: readonly CropSnapshot[],
): CareReference[] {
  const unique = [...new Map(crops.map((crop) => [cropSelectionKey(crop), crop])).values()];
  return unique.map((crop) => {
    const reasons: SuggestionReason[] = [];
    if (cropCalendar({ references, profileId }, crop, ['harvest']).contains(month))
      reasons.push({ code: 'suggestions.harvest' });
    for (const depth of effectiveDepths(references, crop.id, crop.cultivarId))
      reasons.push({
        code: 'suggestions.depth',
        values: { method: depth.planting_method, depth: depth.depth_cm, notes: depth.notes },
        sourceIds: [depth.id],
      });
    return { crop, guidance: effectiveGuidance(references, crop.id, crop.cultivarId), reasons };
  });
}

// Whether the selected area, or else the bed, has ground left without mulch or green manure.
function needsCover({ selected, plan, bed }: SuggestionScope): boolean {
  if (selected) return selected.mulch.length === 0 && selected.purpose !== 'green_manure';
  const assigned = plan.areas.reduce((sum, area) => sum + areaCm2(area), 0);
  return assigned < areaCm2(bed) || plan.areas.some((area) => !area.mulch.length && area.purpose !== 'green_manure');
}
