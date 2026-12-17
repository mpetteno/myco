/*
 * The crops, varieties and seed mixtures offered for an area, each with its reasons and the
 * action that plants it, and the order they are offered in. See docs/suggestions.md,
 * "Choosing plants and green manure".
 */

import type { PlantingSeason } from '@/domain/catalogue/plantingCalendar';
import type { SeedMixture } from '@/domain/catalogue/seedMixture';
import { snapshotSeedMixture } from '@/domain/catalogue/seedMixture';
import type { AreaPurpose, PlanArea } from '@/domain/layout/areaPlan';
import { pickerKey, plantLabel, snapshotPlant } from '@/domain/layout/plantingPlan';
import type { PlantSnapshot } from '@/domain/layout/plantingPlan';

import { replacePatternCrop } from './patternReplacement';
import { addPatternWarnings, evaluatePlants, seasonWeight } from './suggestionReasons';
import type { SuggestionReason, SuggestionScope } from './suggestionReasons';

export type PlantingSuggestion = {
  readonly id: string;
  readonly category: 'planting' | 'green_manure';
  readonly label: string;
  readonly plants: readonly PlantSnapshot[];
  readonly areaId: string;
  readonly reasons: readonly SuggestionReason[];
  readonly season: PlantingSeason;
  readonly action?: {
    readonly selectionKey: string;
    readonly purpose: AreaPurpose;
    readonly componentId?: string;
    readonly planKey?: string;
  };
};

export function cropCandidates(scope: SuggestionScope, selected: PlanArea): PlantingSuggestion[] {
  const { catalogue } = scope;
  return catalogue.plants.flatMap((crop) =>
    [undefined, ...(catalogue.cultivars ?? []).filter((cultivar) => cultivar.cropId === crop.id)].map((cultivar) =>
      cropCandidate(
        scope,
        selected,
        snapshotPlant(crop, catalogue, cultivar),
        cultivar ? pickerKey('cultivar', cultivar.id) : pickerKey('crop', crop.id),
      ),
    ),
  );
}

export function mixtureCandidates(
  scope: SuggestionScope,
  selected: PlanArea,
  mixtures: readonly SeedMixture[],
): PlantingSuggestion[] {
  return mixtures.flatMap((mixture) => {
    let plants: readonly PlantSnapshot[];
    try {
      plants = snapshotSeedMixture(mixture, scope.catalogue).components.map((component) => component.crop);
    } catch {
      // A mixture that cannot be put together from the catalogue is left out.
      return [];
    }
    const evaluated = evaluatePlants(scope, plants, { mixture: true }),
      id = pickerKey('mixture', mixture.id);
    return [
      {
        id,
        category: 'green_manure' as const,
        areaId: selected.id,
        label: mixture.name,
        plants,
        ...evaluated,
        reasons: [...evaluated.reasons, { code: 'suggestions.density' as const }],
        ...(evaluated.season !== 'unavailable'
          ? { action: { selectionKey: id, purpose: 'green_manure' as const } }
          : {}),
      },
    ];
  });
}

/**
 * Sorts candidates best first: in season, without cautions, with known season and spacing, then
 * by name. Missing history is the same for every candidate, so it is a notice, not a rank.
 */
export function sortCandidates(candidates: PlantingSuggestion[]): void {
  candidates.sort(
    (a, b) => compareRanks(rankOf(a), rankOf(b)) || a.label.localeCompare(b.label, 'en') || a.id.localeCompare(b.id),
  );
}

function cropCandidate(
  scope: SuggestionScope,
  selected: PlanArea,
  plant: PlantSnapshot,
  id: string,
): PlantingSuggestion {
  const { mixed, component } = scope;
  const evaluated = evaluatePlants(scope, [plant]);
  const replacement =
    mixed && component
      ? replacePatternCrop(
          scope.plan,
          scope.bed,
          { areaId: selected.id, componentId: component.id, crop: plant },
          scope.patternPreview,
        )
      : undefined;
  if (replacement?.issue && replacement.issue !== 'suggestions.patternIncomplete')
    evaluated.reasons.push({ code: replacement.issue, caution: replacement.issue !== 'suggestions.alreadySelected' });
  if (mixed && (!plant.plantSpacingCm || !plant.rowSpacingCm))
    evaluated.reasons.push({ code: 'suggestions.spacingUnknown' });
  addPatternWarnings(evaluated.reasons, replacement?.preview, { areaId: selected.id, componentId: component?.id });
  const actionable = evaluated.season !== 'unavailable' && (!mixed || !!replacement?.plan);
  const patternAction = mixed && component ? { componentId: component.id, planKey: scope.planKey } : {};
  return {
    id,
    category: 'planting',
    areaId: selected.id,
    label: plantLabel(plant),
    plants: [plant],
    ...evaluated,
    ...(actionable ? { action: { selectionKey: id, purpose: 'crop' as const, ...patternAction } } : {}),
  };
}

// What a candidate is sorted by, most important first; lower comes first.
function rankOf(suggestion: PlantingSuggestion): number[] {
  const has = (code: SuggestionReason['code']) => suggestion.reasons.some((reason) => reason.code === code);
  const caution = suggestion.reasons.some((reason) => reason.caution);
  const uncertain = has('suggestions.spacingUnknown') || has('suggestions.seasonUnknown');
  return [
    suggestion.season === 'now' ? 0 : 1,
    caution ? 1 : 0,
    uncertain ? 1 : 0,
    seasonWeight[suggestion.season],
    has('suggestions.rotationGood') ? 0 : 1,
    has('suggestions.companionGood') ? 0 : 1,
  ];
}

function compareRanks(first: readonly number[], second: readonly number[]): number {
  return first.map((value, index) => value - second[index]).find((difference) => difference !== 0) ?? 0;
}
