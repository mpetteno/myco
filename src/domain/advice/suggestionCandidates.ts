/*
 * The crops and seed mixtures offered for an area, each with its reasons and the action that
 * plants it, and the order they are offered in. A crop is offered without its cultivars, which
 * are chosen in the area's own fields. See docs/suggestions.md, "Choosing plants and green
 * manure".
 */

import { seasonWindow } from '@/domain/catalogue/plantingCalendar';
import type { PlantingSeason } from '@/domain/catalogue/plantingCalendar';
import type { SeedMixture } from '@/domain/catalogue/seedMixture';
import { snapshotSeedMixture } from '@/domain/catalogue/seedMixture';
import type { AreaKind, AreaPurpose, PlanArea } from '@/domain/layout/areaPlan';
import { cropLabel, snapshotCrop } from '@/domain/layout/cropSnapshot';
import type { CropSnapshot } from '@/domain/layout/cropSnapshot';
import { pickerKey } from '@/domain/layout/pickerKey';

import { replacePatternCrop } from './patternReplacement';
import { addPatternWarnings, evaluateCrops, seasonWeight } from './suggestionReasons';
import type { SuggestionReason, SuggestionScope } from './suggestionReasons';

// What a suggestion is for: a crop to grow, or a green manure.
const suggestionCategories = ['planting', 'green_manure'] as const;

type SuggestionCategory = (typeof suggestionCategories)[number];

export type PlantingSuggestion = {
  readonly id: string;
  readonly category: SuggestionCategory;
  readonly label: string;
  readonly crops: readonly CropSnapshot[];
  readonly areaId: string;
  readonly reasons: readonly SuggestionReason[];
  readonly season: PlantingSeason;
  /** The draft has this crop, or this mixture, in the area already. */
  readonly planned?: boolean;
  readonly action?: PlantingAction;
  /** On ground sown broadcast: the same crop scattered again, beside `action`, which sows it in rows. */
  readonly scatter?: PlantingAction;
};

/** What applying a suggestion puts in its area. */
export type PlantingAction = {
  readonly selectionKey: string;
  readonly purpose: AreaPurpose;
  readonly componentId?: string;
  readonly planKey?: string;
  /** On ground sown broadcast: how the crop goes in. */
  readonly sowing?: AreaKind;
};

export function cropCandidates(scope: SuggestionScope, selected: PlanArea): PlantingSuggestion[] {
  const { catalogue } = scope;
  return catalogue.crops.map((crop) =>
    cropCandidate(scope, selected, snapshotCrop(crop, catalogue), pickerKey('crop', crop.id)),
  );
}

export function mixtureCandidates(
  scope: SuggestionScope,
  selected: PlanArea,
  mixtures: readonly SeedMixture[],
): PlantingSuggestion[] {
  return mixtures.flatMap((mixture) => {
    const snapshot = snapshotSeedMixture(mixture, scope.catalogue);
    // A mixture that cannot be put together from the catalogue is left out.
    if ('error' in snapshot) return [];
    const crops = snapshot.mixture.components.map((component) => component.crop);
    const evaluated = evaluateCrops(scope, crops, { isMixture: true }),
      id = pickerKey('mixture', mixture.id);
    return [
      {
        id,
        category: 'green_manure' as const,
        areaId: selected.id,
        label: mixture.name,
        crops,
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

function cropCandidate(scope: SuggestionScope, selected: PlanArea, crop: CropSnapshot, id: string): PlantingSuggestion {
  const { mixed, component } = scope;
  const evaluated = evaluateCrops(scope, [crop]);
  const replacement =
    mixed && component
      ? replacePatternCrop(scope.plan, scope.bed, { areaId: selected.id, componentId: component.id, crop })
      : undefined;
  if (replacement?.issue && replacement.issue !== 'suggestions.patternIncomplete')
    evaluated.reasons.push({ code: replacement.issue, caution: replacement.issue !== 'suggestions.alreadySelected' });
  if (mixed && (!crop.plantSpacingCm || !crop.rowSpacingCm))
    evaluated.reasons.push({ code: 'suggestions.spacingUnknown' });
  addPatternWarnings(evaluated.reasons, replacement?.preview, { areaId: selected.id, componentId: component?.id });
  const actionable = evaluated.season !== 'unavailable' && (!mixed || !!replacement?.plan);
  const patternAction = mixed && component ? { componentId: component.id, planKey: scope.planKey } : {};
  const action: PlantingAction = { selectionKey: id, purpose: 'crop', ...patternAction };
  return {
    id,
    category: 'planting',
    areaId: selected.id,
    label: cropLabel(crop),
    crops: [crop],
    ...evaluated,
    ...(actionable ? sowingActions(scope, selected, { crop, action, season: evaluated.season }) : {}),
  };
}

// How a crop can be put in the selected area. Ground sown broadcast takes it in rows, and
// scattered again when it can be sown directly in these months; a crop without distances, as a
// green manure is, can only be scattered.
function sowingActions(
  { references, profileId, months }: SuggestionScope,
  selected: PlanArea,
  { crop, action, season }: { crop: CropSnapshot; action: PlantingAction; season: PlantingSeason },
): Pick<PlantingSuggestion, 'action' | 'scatter'> {
  if (selected.kind !== 'broadcast') return { action };
  const scattered: PlantingAction = { ...action, sowing: 'broadcast' };
  if (!crop.plantSpacingCm || !crop.rowSpacingCm) return { action: scattered };
  const direct = seasonWindow({ references, profileId }, crop, months, ['direct_sowing']).season;
  const rows: PlantingAction = { ...action, sowing: 'rows' };
  return { action: rows, ...(direct === 'now' || season === 'unknown' ? { scatter: scattered } : {}) };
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
    has('suggestions.rotationGood') || has('suggestions.manureGood') ? 0 : 1,
    has('suggestions.companionGood') ? 0 : 1,
  ];
}

function compareRanks(first: readonly number[], second: readonly number[]): number {
  return first.map((value, index) => value - second[index]).find((difference) => difference !== 0) ?? 0;
}
