/*
 * The care rules a crop, or one of its cultivars, has: its own and those it inherits from its
 * crop and its family. A rule that names another takes its place for its owner and those below,
 * and the nearest owner wins: the cultivar, then the crop, then the family. The rule a crop
 * follows is worked out here, for the care to do, the care of a planting and the advice on
 * mulching alike.
 * See docs/catalogues.md, "Care after planting".
 */

import { careKinds } from './referenceOptions';
import type { CareRule, ReferenceTablesWithCrops } from './referenceTables';

/** A family, a crop of it, or a cultivar of that crop, as its care rules are looked up. */
export type CareEntry = { readonly familyId?: string; readonly cropId?: string; readonly cultivarId?: string };

/** One care rule as an entry has it. */
export type EntryCare = {
  /** The rule first written, which the others of the same care name. */
  readonly root: CareRule;
  /** The entry's own rule: the root when the entry wrote it, else its replacement, when it has one. */
  readonly own?: CareRule;
  /** What the entry takes from above when it has none of its own: its crop's replacement, else the root. */
  readonly inherited?: CareRule;
};

/** A care rule as a crop follows it, with the id of the rule first written, which activities and marks name. */
export type FollowedCare = { readonly rule: CareRule; readonly ruleId: string };

// A crop as its care rules are looked up: with its cultivar, if any, and its family.
type CropOfCare = { readonly id: string; readonly cultivarId?: string; readonly familyId?: string };

/** The longest web address a care rule gives as its source. */
export const MAX_CARE_SOURCE_LENGTH = 500;

/** The longest a care rule waits after planting, the latest day it ends and the latest its second step comes, in days. */
export const MAX_CARE_DAYS = 730;

/** The longest wait between two times of a care rule, in days. */
export const MAX_CARE_REPEAT_DAYS = 365;

// How near to an entry a rule is written, from its family up to its cultivar.
const OF_FAMILY = 1;
const OF_CROP = 2;
const OF_CULTIVAR = 3;

/**
 * The care rules of `entry`, each with the entry's own rule and the one it inherits. One switched
 * off (`applies` false) is listed too. In the order they are read: by kind, then by the day they
 * start, then by name.
 */
export function careRulesOf(rules: readonly CareRule[], entry: CareEntry): EntryCare[] {
  const own = ownLevel(entry);
  const near = rules.flatMap((rule) => {
    const level = nearness(rule, entry);
    return level ? [{ rule, level }] : [];
  });
  return near
    .filter(({ rule }) => !rule.replaces_id)
    .map(({ rule: root, level }): EntryCare => {
      const replacements = near.filter(({ rule }) => rule.replaces_id === root.id);
      const above = replacements.find((item) => item.level < own)?.rule;
      return {
        root,
        own: level === own ? root : replacements.find((item) => item.level === own)?.rule,
        inherited: level === own ? undefined : (above ?? root),
      };
    })
    .sort(
      (a, b) =>
        careKinds.indexOf(a.root.kind) - careKinds.indexOf(b.root.kind) ||
        (a.root.start_days ?? Infinity) - (b.root.start_days ?? Infinity) ||
        a.root.name.localeCompare(b.root.name, 'en'),
    );
}

/**
 * The care rules a crop follows, each as the crop has it: its cultivar's own, else its crop's,
 * else its family's. One switched off for it is left out. In the order of `careRulesOf`.
 */
export function followedCareRules(rules: readonly CareRule[], crop: CropOfCare): FollowedCare[] {
  const entry = { familyId: crop.familyId, cropId: crop.id, cultivarId: crop.cultivarId };
  return careRulesOf(rules, entry).flatMap(({ root, own, inherited }) => {
    const rule = own ?? inherited ?? root;
    return rule.applies ? [{ rule, ruleId: root.id }] : [];
  });
}

/** The care rules a crop follows when it does not say its family: the catalogue says it. */
export function catalogueCareRules(
  references: ReferenceTablesWithCrops,
  crop: Omit<CropOfCare, 'familyId'>,
): FollowedCare[] {
  const familyId = references.plantCatalogue.crops.find(({ id }) => id === crop.id)?.familyId;
  return followedCareRules(references.care_rules, { id: crop.id, cultivarId: crop.cultivarId, familyId });
}

/** Whether `url` is a web address a care rule may give as its source. */
export const isCareSource = (url: string): boolean => /^https?:\/\/\S+$/.test(url);

// How near a rule of the entry's own is written.
function ownLevel({ cropId, cultivarId }: CareEntry): number {
  if (cultivarId) return OF_CULTIVAR;
  return cropId ? OF_CROP : OF_FAMILY;
}

// How near to the entry a rule is written: its cultivar, its crop, its family; 0 when it is another's.
function nearness(rule: CareRule, { familyId, cropId, cultivarId }: CareEntry): number {
  if (rule.cultivar_id) return rule.cultivar_id === cultivarId ? OF_CULTIVAR : 0;
  if (rule.crop_id) return rule.crop_id === cropId ? OF_CROP : 0;
  return rule.family_id === familyId ? OF_FAMILY : 0;
}
