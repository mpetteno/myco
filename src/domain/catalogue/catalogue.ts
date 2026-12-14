import { MAX_NAME_LENGTH, MAX_NOTES_LENGTH } from '@/domain/fieldLimits';
import { GRID_SIZE_CM, isOnGridCm } from '@/domain/layout/garden';
import { english } from '@/shared/i18n/i18n';
import type { TranslationKey, Translator } from '@/shared/i18n/i18n';
export type CatalogueRecord = { id: string; name: string; notes: string; version: number };
export type Spacing = { plantSpacingCm: number | null; rowSpacingCm: number | null };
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
    familyId: string;
    borderDistanceCm: number;
    scientificName?: string;
    livingMulchEnabled?: boolean;
    moonPreference?: MoonPreference;
  };
export const DEFAULT_BORDER_DISTANCE_CM = 15;
export const MAX_SCIENTIFIC_NAME_LENGTH = 200;
export type CompanionTarget = { kind: 'family' | 'plant' | 'cultivar'; id: string };
export type CompanionRule = {
  id: string;
  first: CompanionTarget;
  second: CompanionTarget;
  relationship: 'companion' | 'caution';
  notes: string;
  version: number;
};
export type Catalogue = {
  families: PlantFamily[];
  plants: PlantType[];
  rules: CompanionRule[];
  cultivars?: PlantCultivar[];
  isAdmin: boolean;
};
export type FamilyDetails = Omit<PlantFamily, 'id' | 'version'>;
export type PlantDetails = Omit<PlantType, 'id' | 'version'>;
export type RuleDetails = Omit<CompanionRule, 'id' | 'version'>;

export const targetKey = (target: CompanionTarget): string => `${target.kind}:${target.id}`;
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
export function effectiveSpacing(plant: PlantType, families: PlantFamily[]): Spacing {
  const family = families.find((item) => item.id === plant.familyId);
  return {
    plantSpacingCm: plant.plantSpacingCm ?? family?.plantSpacingCm ?? null,
    rowSpacingCm: plant.rowSpacingCm ?? family?.rowSpacingCm ?? null,
  };
}

// Reference recommendations stay separate from future plan-specific exceptions.
export function recommendedPairSpacing(first: Spacing, second: Spacing): Spacing {
  const larger = (a: number | null, b: number | null) => (a === null || b === null ? null : Math.max(a, b));
  return {
    plantSpacingCm: larger(first.plantSpacingCm, second.plantSpacingCm),
    rowSpacingCm: larger(first.rowSpacingCm, second.rowSpacingCm),
  };
}

/** How two crops stand as neighbours; unknown when no rule names the pair. */
export type CompanionVerdict = CompanionRule['relationship'] | 'unknown';
/** The verdict for two neighbouring crops and the rules it rests on. */
export type CompanionAdvice = { relationship: CompanionVerdict; rules: CompanionRule[] };
export function companionAdvice(
  first: Pick<PlantType, 'id' | 'familyId'> & { cultivarId?: string },
  second: Pick<PlantType, 'id' | 'familyId'> & { cultivarId?: string },
  rules: CompanionRule[],
): CompanionAdvice {
  const matches = (target: CompanionTarget, plant: Pick<PlantType, 'id' | 'familyId'> & { cultivarId?: string }) =>
    target.kind === 'cultivar'
      ? target.id === plant.cultivarId
      : target.kind === 'plant'
        ? target.id === plant.id
        : target.id === plant.familyId;
  const matching = rules.filter(
    (rule) =>
      (matches(rule.first, first) && matches(rule.second, second)) ||
      (matches(rule.first, second) && matches(rule.second, first)),
  );
  // A cultivar endpoint outranks even two crop endpoints.
  const specificity = (rule: CompanionRule) =>
    ({ family: 0, plant: 1, cultivar: 3 })[rule.first.kind] + { family: 0, plant: 1, cultivar: 3 }[rule.second.kind];
  const priority = Math.max(-1, ...matching.map(specificity));
  const applicable = matching.filter((rule) => specificity(rule) === priority);
  return {
    relationship:
      applicable.length === 0
        ? ('unknown' as const)
        : applicable.some((rule) => rule.relationship === 'caution')
          ? ('caution' as const)
          : ('companion' as const),
    rules: applicable,
  };
}

export type PlantCultivar = CatalogueRecord &
  Spacing & {
    plantTypeId: string;
    borderDistanceCm: number | null;
    livingMulchEnabled: boolean | null;
    moonPreference?: MoonPreference | null;
  };
export function effectiveCultivar(crop: PlantType, cultivar?: PlantCultivar): PlantType {
  if (!cultivar) return crop;
  if (cultivar.plantTypeId !== crop.id) throw new Error('Cultivar does not belong to this crop.');
  return {
    ...crop,
    plantSpacingCm: cultivar.plantSpacingCm ?? crop.plantSpacingCm,
    rowSpacingCm: cultivar.rowSpacingCm ?? crop.rowSpacingCm,
    borderDistanceCm: cultivar.borderDistanceCm ?? crop.borderDistanceCm,
    livingMulchEnabled: cultivar.livingMulchEnabled ?? crop.livingMulchEnabled ?? false,
    ...(cultivar.moonPreference && { moonPreference: cultivar.moonPreference }),
  };
}
