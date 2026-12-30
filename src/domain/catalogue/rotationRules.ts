/*
 * What the rotation rules say about growing one crop after another. The most specific rule wins,
 * cultivar over crop over family, and among equals a caution wins. With no rule at all, a crop
 * after one of its own family is to be avoided.
 * See docs/suggestions.md, "What history establishes".
 */

import type { CropSnapshot } from '@/domain/layout/cropSnapshot';

import { companionTargetKey, ruleSideWeights } from './catalogue';
import type { RotationRelationship } from './referenceOptions';
import type { RotationRule } from './referenceTables';

const ruleSides = ['current', 'previous'] as const;

/** Which side of a rotation rule a crop is on: the one growing now or the one that grew before. */
export type RuleSide = (typeof ruleSides)[number];

type RotationCrop = Pick<CropSnapshot, 'id' | 'familyId' | 'cultivarId'>;

/** What the rotation rules say about growing one crop after another. */
export type RotationAdvice = {
  /** The most specific rules that match the two crops. */
  readonly rules: readonly RotationRule[];
  readonly relationship: RotationRelationship | 'unknown';
  /** True when no rule matches and both crops belong to the same family, which is a crop to avoid. */
  readonly automatic: boolean;
};

/** How specific one side of a rule is, by what it names: `ruleSideWeights`. */
export function sideWeight(cultivarId: string | null | undefined, cropId: string | null | undefined): number {
  if (cultivarId) return ruleSideWeights.cultivar;
  return cropId ? ruleSideWeights.crop : ruleSideWeights.family;
}

export const automaticFamilyPredecessor = (familyId: string | undefined): string | undefined =>
  familyId?.trim() ? companionTargetKey({ kind: 'family', id: familyId }) : undefined;

/**
 * Explicit rules always take precedence over the calculated family fallback.
 * Preserve the existing specificity weights and caution-first tie breaking.
 */
export function rotationAdvice(
  current: RotationCrop,
  previous: RotationCrop,
  rules: readonly RotationRule[],
): RotationAdvice {
  const score = (rule: RotationRule) =>
    sideWeight(rule.current_cultivar_id, rule.current_crop_id) +
    sideWeight(rule.previous_cultivar_id, rule.previous_crop_id);
  const matching = rules.filter(
    (rule) => ruleMatches(rule, 'current', current) && ruleMatches(rule, 'previous', previous),
  );
  const priority = Math.max(-1, ...matching.map(score));
  const applicable = matching.filter((rule) => score(rule) === priority);
  const automatic =
    !applicable.length && !!automaticFamilyPredecessor(current.familyId) && current.familyId === previous.familyId;
  const relationship = rotationRelationship(applicable, automatic);
  return { rules: applicable, relationship, automatic } as const;
}

// A rule side names a cultivar, a crop or a family; the most specific one it names must match.
function ruleMatches(rule: RotationRule, side: RuleSide, crop: RotationCrop): boolean {
  if (rule[`${side}_cultivar_id`]) return rule[`${side}_cultivar_id`] === crop.cultivarId;
  if (rule[`${side}_crop_id`]) return rule[`${side}_crop_id`] === crop.id;
  return rule[`${side}_family_id`] === crop.familyId;
}

function rotationRelationship(applicable: readonly RotationRule[], automatic: boolean): RotationAdvice['relationship'] {
  if (applicable.some((rule) => rule.relationship === 'avoid_after') || automatic) return 'avoid_after';
  return applicable.length ? 'favourable_after' : 'unknown';
}
