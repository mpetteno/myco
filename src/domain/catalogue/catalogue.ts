/*
 * The plant catalogue: families, crops, cultivars and the companion rules between them. An empty
 * spacing is inherited, cultivar from crop and crop from family, and is unknown when all are
 * empty. Spacings are any positive cm; the border distance is a multiple of the 5 cm grid.
 * See docs/catalogues.md, "Using the catalogue".
 */

import { MAX_NAME_LENGTH, MAX_NOTES_LENGTH } from '@/domain/fieldLimits';
import { GRID_SIZE_CM, isOnGridCm } from '@/domain/layout/garden';
import type { Message, TranslationKey } from '@/shared/i18n/i18n';

import { validateFormats } from './formats';

export type CatalogueRecord = {
  readonly id: string;
  readonly name: string;
  readonly notes: string;
  readonly version: number;
};

export type Spacing = { readonly plantSpacingCm: number | null; readonly rowSpacingCm: number | null };

export type PlantFamily = CatalogueRecord &
  Spacing & {
    /** Advice notes a green manure of this family that grew before a crop of the same family. */
    readonly greenManureNote?: boolean;
  };

export const moonPreferences = ['any', 'waxing', 'waning'] as const;

export type MoonPreference = (typeof moonPreferences)[number];

/** The message that names each preference. */
export const moonPreferenceLabels = {
  any: 'planning.any',
  waxing: 'planning.waxing',
  waning: 'planning.waning',
} as const satisfies Record<MoonPreference, TranslationKey>;

export type Crop = CatalogueRecord &
  Spacing & {
    readonly familyId: string;
    readonly borderDistanceCm: number;
    readonly scientificName?: string;
    readonly livingMulchEnabled?: boolean;
    readonly moonPreference?: MoonPreference;
    /** The formats the crop comes in (formats.ts); none when it lists none. */
    readonly formats?: readonly string[];
  };

export const DEFAULT_BORDER_DISTANCE_CM = 15;

export const MAX_SCIENTIFIC_NAME_LENGTH = 200;

/**
 * How specific one side of a companion or rotation rule is. The sides add up: a cultivar on one
 * side outranks even a crop on both, and a crop outranks a family.
 */
export const ruleSideWeights: Readonly<Record<CompanionTarget['kind'], number>> = { family: 0, crop: 1, cultivar: 3 };

/** What a companion or rotation rule can be about, from the widest to the narrowest. */
export const targetKinds = ['family', 'crop', 'cultivar'] as const;

export type CompanionTarget = { readonly kind: (typeof targetKinds)[number]; readonly id: string };

export type CompanionRule = {
  readonly id: string;
  readonly first: CompanionTarget;
  readonly second: CompanionTarget;
  readonly relationship: 'companion' | 'caution';
  readonly notes: string;
  readonly version: number;
};

export type PlantCatalogue = {
  readonly families: readonly PlantFamily[];
  readonly crops: readonly Crop[];
  readonly rules: readonly CompanionRule[];
  readonly cultivars?: readonly PlantCultivar[];
};

export type FamilyDetails = Omit<PlantFamily, 'id' | 'version'>;

export type CropDetails = Omit<Crop, 'id' | 'version'>;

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
    /** The formats the cultivar comes in; with none it offers its crop's. */
    readonly formats?: readonly string[];
    /** The cultivar's photo in storage, when it has one. */
    readonly photoPath?: string | null;
  };

/** The values a crop, or one of its cultivars, is grown with (`effectiveCrop`). */
export type EffectiveCrop = Spacing & {
  readonly borderDistanceCm: number;
  readonly livingMulchEnabled: boolean;
  readonly moonPreference: MoonPreference;
};

// A crop as a companion rule sees it: its own id, its family and, when chosen, its cultivar.
type CompanionCrop = Pick<Crop, 'id' | 'familyId'> & { cultivarId?: string };

/**
 * A target as one text, `kind:id`: the value of an option, and how the two sides of a companion
 * rule are ordered. The database writes the same text in `companion_rules.first_key` and
 * `second_key` and refuses a pair out of order, so the words of the kinds are its words.
 */
export const companionTargetKey = (target: CompanionTarget): string => `${target.kind}:${target.id}`;

/** The target a `companionTargetKey` names; null when the kind is not one of the three or the id is missing. */
export function parseCompanionTargetKey(key: string): CompanionTarget | null {
  const at = key.indexOf(':');
  const kind = targetKinds.find((item) => item === key.slice(0, at));
  const id = key.slice(at + 1);
  return kind && at > 0 && id ? { kind, id } : null;
}

export function orderedTargets(first: CompanionTarget, second: CompanionTarget): [CompanionTarget, CompanionTarget] {
  return companionTargetKey(first) <= companionTargetKey(second) ? [first, second] : [second, first];
}

export function parseSpacingCm(value: string): number | null {
  return value.trim() ? Number(value) : null;
}

export function validateSpacing(spacing: Spacing): Message | null {
  return [spacing.plantSpacingCm, spacing.rowSpacingCm].every(
    (value) => value === null || (Number.isFinite(value) && value > 0 && value <= Number.MAX_SAFE_INTEGER),
  )
    ? null
    : { key: 'catalogue.invalidSpacing' };
}

export function validateDetails(details: FamilyDetails): Message | null {
  if (!details.name.trim() || details.name.trim().length > MAX_NAME_LENGTH) return { key: 'catalogue.invalidName' };
  if (details.notes.length > MAX_NOTES_LENGTH) return { key: 'catalogue.notesLimit' };
  return validateSpacing(details);
}

export function validateBorderDistanceCm(value: number): Message | null {
  return isOnGridCm(value) && value >= GRID_SIZE_CM ? null : { key: 'catalogue.invalidBorder' };
}

export function validateCropDetails(details: CropDetails): Message | null {
  if ((details.scientificName?.length ?? 0) > MAX_SCIENTIFIC_NAME_LENGTH)
    return { key: 'catalogue.scientificNameLimit' };
  return (
    validateDetails(details) ??
    (!details.familyId ? { key: 'catalogue.familyRequired' } : null) ??
    validateBorderDistanceCm(details.borderDistanceCm) ??
    validateFormats(details.formats ?? [])
  );
}

export function companionAdvice(
  first: CompanionCrop,
  second: CompanionCrop,
  rules: readonly CompanionRule[],
): CompanionAdvice {
  const matching = rules.filter(
    (rule) =>
      (targetMatches(rule.first, first) && targetMatches(rule.second, second)) ||
      (targetMatches(rule.first, second) && targetMatches(rule.second, first)),
  );
  const specificity = (rule: CompanionRule) => ruleSideWeights[rule.first.kind] + ruleSideWeights[rule.second.kind];
  const priority = Math.max(-1, ...matching.map(specificity));
  const applicable = matching.filter((rule) => specificity(rule) === priority);
  return { relationship: companionVerdict(applicable), rules: applicable };
}

/**
 * Whether the notes of a companion rule explain it. A single word, or the very name of one of the
 * two crops, is only what the rule's source called the plant, and says nothing beside the names.
 */
export function explainsPair(notes: string, names: readonly string[]): boolean {
  const text = notes.trim().toLowerCase();
  return /\s/.test(text) && !names.some((name) => name.trim().toLowerCase() === text);
}

/**
 * What a crop, or one of its cultivars, is grown with: each value the cultivar sets, else the
 * crop's, else, for spacing, its family's. A cultivar's own moon preference, "any" included,
 * replaces its crop's.
 */
export function effectiveCrop(crop: Crop, cultivar?: PlantCultivar, family?: PlantFamily): EffectiveCrop {
  if (cultivar && cultivar.cropId !== crop.id) throw new Error('Cultivar does not belong to this crop.');
  return {
    plantSpacingCm: cultivar?.plantSpacingCm ?? crop.plantSpacingCm ?? family?.plantSpacingCm ?? null,
    rowSpacingCm: cultivar?.rowSpacingCm ?? crop.rowSpacingCm ?? family?.rowSpacingCm ?? null,
    borderDistanceCm: cultivar?.borderDistanceCm ?? crop.borderDistanceCm,
    livingMulchEnabled: cultivar?.livingMulchEnabled ?? crop.livingMulchEnabled ?? false,
    moonPreference: cultivar?.moonPreference ?? crop.moonPreference ?? 'any',
  };
}

function targetMatches(target: CompanionTarget, crop: CompanionCrop): boolean {
  if (target.kind === 'cultivar') return target.id === crop.cultivarId;
  if (target.kind === 'crop') return target.id === crop.id;
  return target.id === crop.familyId;
}

// Any caution among the rules that apply outweighs their companions.
function companionVerdict(applicable: readonly CompanionRule[]): CompanionVerdict {
  if (applicable.length === 0) return 'unknown';
  return applicable.some((rule) => rule.relationship === 'caution') ? 'caution' : 'companion';
}
