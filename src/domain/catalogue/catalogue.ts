/*
 * The plant catalogue: families, crops, varieties and the companion rules between them. An empty
 * spacing is inherited, variety from crop and crop from family, and is unknown when all are
 * empty. Spacings are any positive cm; the border distance is a multiple of the 5 cm grid.
 * See docs/catalogues.md, "Using the catalogue".
 */

import { MAX_NAME_LENGTH, MAX_NOTES_LENGTH } from '@/domain/fieldLimits';
import { GRID_SIZE_CM, isOnGridCm } from '@/domain/layout/garden';
import { english } from '@/shared/i18n/i18n';
import type { TranslationKey, Translator } from '@/shared/i18n/i18n';

export type CatalogueRecord = {
  readonly id: string;
  readonly name: string;
  readonly notes: string;
  readonly version: number;
};

export type Spacing = { readonly plantSpacingCm: number | null; readonly rowSpacingCm: number | null };

export type PlantFamily = CatalogueRecord & Spacing;

export const moonPreferences = ['any', 'waxing', 'waning'] as const;

export type MoonPreference = (typeof moonPreferences)[number];

/** The message that names each preference. */
export const moonPreferenceLabels = {
  any: 'planning.any',
  waxing: 'planning.waxing',
  waning: 'planning.waning',
} as const satisfies Record<MoonPreference, TranslationKey>;

export type PlantType = CatalogueRecord &
  Spacing & {
    readonly familyId: string;
    readonly borderDistanceCm: number;
    readonly scientificName?: string;
    readonly livingMulchEnabled?: boolean;
    readonly moonPreference?: MoonPreference;
  };

export const DEFAULT_BORDER_DISTANCE_CM = 15;

export const MAX_SCIENTIFIC_NAME_LENGTH = 200;

/**
 * What a companion or rotation rule can be about, from the widest to the narrowest. A crop is
 * called `plant` here because the database is: see `targetKey`.
 */
export const targetKinds = ['family', 'plant', 'cultivar'] as const;

export type CompanionTarget = { readonly kind: (typeof targetKinds)[number]; readonly id: string };

export type CompanionRule = {
  readonly id: string;
  readonly first: CompanionTarget;
  readonly second: CompanionTarget;
  readonly relationship: 'companion' | 'caution';
  readonly notes: string;
  readonly version: number;
};

export type Catalogue = {
  readonly families: readonly PlantFamily[];
  readonly plants: readonly PlantType[];
  readonly rules: readonly CompanionRule[];
  readonly cultivars?: readonly PlantCultivar[];
  readonly isAdmin: boolean;
};

export type FamilyDetails = Omit<PlantFamily, 'id' | 'version'>;

export type PlantDetails = Omit<PlantType, 'id' | 'version'>;

/** How two crops stand as neighbours; unknown when no rule names the pair. */
export type CompanionVerdict = CompanionRule['relationship'] | 'unknown';

/** The verdict for two neighbouring crops and the rules it rests on. */
export type CompanionAdvice = { readonly relationship: CompanionVerdict; readonly rules: readonly CompanionRule[] };

export type PlantCultivar = CatalogueRecord &
  Spacing & {
    readonly cropId: string;
    readonly borderDistanceCm: number | null;
    readonly livingMulchEnabled: boolean | null;
    readonly moonPreference?: MoonPreference | null;
    /** The variety's photo in storage, when it has one. */
    readonly photoPath?: string | null;
  };

/** The values a crop, or one of its varieties, is grown with (`effectiveCrop`). */
export type EffectiveCrop = Spacing & {
  readonly borderDistanceCm: number;
  readonly livingMulchEnabled: boolean;
  readonly moonPreference: MoonPreference;
};

// A crop as a companion rule sees it: its own id, its family and, when chosen, its variety.
type CompanionPlant = Pick<PlantType, 'id' | 'familyId'> & { cultivarId?: string };

/**
 * A target as one text, `kind:id`: the value of an option, and how the two sides of a companion
 * rule are ordered. The database writes the same text in `companion_rules.first_key` and
 * `second_key` and refuses a pair out of order, so the words of the kinds are its words.
 */
export const targetKey = (target: CompanionTarget): string => `${target.kind}:${target.id}`;

/** The target a `targetKey` names; null when the kind is not one of the three or the id is missing. */
export function parseTargetKey(key: string): CompanionTarget | null {
  const at = key.indexOf(':');
  const kind = targetKinds.find((item) => item === key.slice(0, at));
  const id = key.slice(at + 1);
  return kind && at > 0 && id ? { kind, id } : null;
}

export function orderedTargets(first: CompanionTarget, second: CompanionTarget): [CompanionTarget, CompanionTarget] {
  return targetKey(first) <= targetKey(second) ? [first, second] : [second, first];
}

export function parseSpacingCm(value: string): number | null {
  return value.trim() ? Number(value) : null;
}

export function validateSpacing(spacing: Spacing, t: Translator = english): string | null {
  return [spacing.plantSpacingCm, spacing.rowSpacingCm].every(
    (value) => value === null || (Number.isFinite(value) && value > 0 && value <= Number.MAX_SAFE_INTEGER),
  )
    ? null
    : t('catalogue.invalidSpacing');
}

export function validateDetails(details: FamilyDetails, t: Translator = english): string | null {
  if (!details.name.trim() || details.name.trim().length > MAX_NAME_LENGTH) return t('catalogue.invalidName');
  if (details.notes.length > MAX_NOTES_LENGTH) return t('catalogue.notesLimit');
  return validateSpacing(details, t);
}

export function validateBorderDistanceCm(value: number, t: Translator = english): string | null {
  return isOnGridCm(value) && value >= GRID_SIZE_CM ? null : t('catalogue.invalidBorder');
}

export function validatePlantDetails(details: PlantDetails, t: Translator = english): string | null {
  if ((details.scientificName?.length ?? 0) > MAX_SCIENTIFIC_NAME_LENGTH) return t('catalogue.scientificNameLimit');
  return (
    validateDetails(details, t) ??
    (!details.familyId ? t('catalogue.familyRequired') : null) ??
    validateBorderDistanceCm(details.borderDistanceCm, t)
  );
}

export function companionAdvice(
  first: CompanionPlant,
  second: CompanionPlant,
  rules: readonly CompanionRule[],
): CompanionAdvice {
  const matching = rules.filter(
    (rule) =>
      (targetMatches(rule.first, first) && targetMatches(rule.second, second)) ||
      (targetMatches(rule.first, second) && targetMatches(rule.second, first)),
  );
  // A cultivar endpoint outranks even two crop endpoints.
  const specificity = (rule: CompanionRule) =>
    ({ family: 0, plant: 1, cultivar: 3 })[rule.first.kind] + { family: 0, plant: 1, cultivar: 3 }[rule.second.kind];
  const priority = Math.max(-1, ...matching.map(specificity));
  const applicable = matching.filter((rule) => specificity(rule) === priority);
  return { relationship: companionVerdict(applicable), rules: applicable };
}

/**
 * What a crop, or one of its varieties, is grown with: each value the variety sets, else the
 * crop's, else, for spacing, its family's. A variety's own moon preference, "any" included,
 * replaces its crop's.
 */
export function effectiveCrop(crop: PlantType, variety?: PlantCultivar, family?: PlantFamily): EffectiveCrop {
  if (variety && variety.cropId !== crop.id) throw new Error('Cultivar does not belong to this crop.');
  return {
    plantSpacingCm: variety?.plantSpacingCm ?? crop.plantSpacingCm ?? family?.plantSpacingCm ?? null,
    rowSpacingCm: variety?.rowSpacingCm ?? crop.rowSpacingCm ?? family?.rowSpacingCm ?? null,
    borderDistanceCm: variety?.borderDistanceCm ?? crop.borderDistanceCm,
    livingMulchEnabled: variety?.livingMulchEnabled ?? crop.livingMulchEnabled ?? false,
    moonPreference: variety?.moonPreference ?? crop.moonPreference ?? 'any',
  };
}

function targetMatches(target: CompanionTarget, plant: CompanionPlant): boolean {
  if (target.kind === 'cultivar') return target.id === plant.cultivarId;
  if (target.kind === 'plant') return target.id === plant.id;
  return target.id === plant.familyId;
}

// Any caution among the rules that apply outweighs their companions.
function companionVerdict(applicable: readonly CompanionRule[]): CompanionVerdict {
  if (applicable.length === 0) return 'unknown';
  return applicable.some((rule) => rule.relationship === 'caution') ? 'caution' : 'companion';
}
