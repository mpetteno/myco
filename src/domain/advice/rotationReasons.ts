/*
 * What growing after the earlier crops of a piece of ground says: the wait between crops of one
 * family, and the rotation rules. Only vegetables are a reason for caution. A green manure is
 * turned in for the next crop, so it adds no wait: a rule in its favour still counts, and a crop
 * after a green manure of its own family is noted where the catalogue says so of the family, as
 * of the brassicas. A crop counts only when it covered at least a tenth of the ground asked
 * about. See docs/suggestions.md, "What history establishes".
 */

import { effectiveGuidance } from '@/domain/catalogue/cropGuidance';
import type { ReferenceTablesWithCrops } from '@/domain/catalogue/referenceTables';
import { rotationAdvice } from '@/domain/catalogue/rotationRules';
import type { CropSnapshot } from '@/domain/layout/cropSnapshot';
import { cropLabel } from '@/domain/layout/cropSnapshot';
import type { RectCm } from '@/domain/layout/geometry';
import { areaCm2, intersect, subtract } from '@/domain/layout/geometry';
import { shiftYears } from '@/shared/units/days';
import { FULL_PERCENT } from '@/shared/units/percent';

import type { GroundObservation } from './groundHistory';
import { precedingCrops } from './groundHistory';
import type { SuggestionReason } from './suggestionReasons';

/** The part of the ground a crop must have covered to count. */
export const LEAST_SHARE = 0.1;

/** An earlier crop of the ground and how much of it that crop covered. */
export type GroundShare = { readonly observation: GroundObservation; readonly overlapCm2: number };

/** The crops that grew last on each portion of the ground, and the ground nothing is known of. */
export type PrecedingEvidence = { readonly unknownAreaCm2: number; readonly crops: readonly GroundShare[] };

/** What rotation is weighed against: the ground asked about and what grew there. */
export type RotationGround = {
  readonly target: readonly RectCm[];
  readonly date: string;
  /** Every vegetable seen on the ground. */
  readonly vegetables: readonly GroundObservation[];
  /** The vegetables grown last on each portion, whatever green manure came after them. */
  readonly preceding: readonly GroundShare[];
  /** The green manures that nothing was grown over. */
  readonly manures: readonly GroundShare[];
};

// A reason before its share of the ground is known to be large enough.
type Finding = { readonly reason: SuggestionReason; readonly overlapCm2: number };

export function precedingEvidence(history: readonly GroundObservation[], target: readonly RectCm[]): PrecedingEvidence {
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

export function rotationGround(
  history: readonly GroundObservation[],
  target: readonly RectCm[],
  date: string,
): RotationGround {
  const vegetables = history.filter((observation) => !observation.greenManure);
  return {
    target,
    date,
    vegetables,
    preceding: precedingEvidence(vegetables, target).crops,
    manures: precedingEvidence(history, target).crops.filter(({ observation }) => observation.greenManure),
  };
}

export function rotationReasons(
  references: ReferenceTablesWithCrops | null,
  ground: RotationGround,
  crop: CropSnapshot,
): SuggestionReason[] {
  const waits = waitReasons(references, ground, crop);
  const earlier = ground.preceding.flatMap((share) => {
    const finding = ruleFinding(references, crop, share);
    // The wait already speaks of a crop of the same family.
    const said = finding?.reason.code === 'suggestions.rotationFamily' && waits.crops.has(share.observation.crop.id);
    return finding && !said ? [finding] : [];
  });
  const manures = ground.manures.flatMap((share) => manureFinding(references, crop, share) ?? []);
  return [...waits.reasons, ...enoughGround(earlier, ground.target), ...enoughGround(manures, ground.target)];
}

/** The values split by their key, each group in the order found. */
export function grouped<Value>(values: readonly Value[], keyOf: (value: Value) => string): Value[][] {
  const groups = new Map<string, Value[]>();
  for (const value of values) {
    const key = keyOf(value);
    const group = groups.get(key);
    if (group) group.push(value);
    else groups.set(key, [value]);
  }
  return [...groups.values()];
}

/** The crop a group of observations of one crop is named by: without a cultivar when they differ. */
export function sharedName(seen: readonly GroundObservation[]): CropSnapshot {
  const [{ crop }] = seen;
  if (seen.every((observation) => observation.crop.cultivarId === crop.cultivarId)) return crop;
  const { cultivarId: _id, cultivarName: _name, cultivarVersion: _version, ...plain } = crop;
  return plain;
}

/** The part of the target that the rectangles cover together, from 0 to 1. */
export function coveredShare(grounds: readonly RectCm[], target: readonly RectCm[]): number {
  const left = grounds.reduce<readonly RectCm[]>(
    (parts, ground) => parts.flatMap((part) => subtract(part, ground)),
    target,
  );
  const whole = surfaceCm2(target);
  return (whole - surfaceCm2(left)) / whole;
}

// The vegetables of the family of `crop` that grew here within its wait, one reason each.
function waitReasons(
  references: ReferenceTablesWithCrops | null,
  { target, date, vegetables }: RotationGround,
  crop: CropSnapshot,
): { crops: ReadonlySet<string>; reasons: SuggestionReason[] } {
  const crops = new Set<string>();
  const reasons: SuggestionReason[] = [];
  const years = references ? (effectiveGuidance(references, crop.id, crop.cultivarId).rotation_years ?? 0) : 0;
  if (years <= 0) return { crops, reasons };
  // A crop still recorded has no known removal day, so it is taken to be there today. For one
  // that is gone, the day it was first seen missing is the latest it can have been removed.
  const recent = vegetables.filter(
    (observation) =>
      observation.crop.familyId === crop.familyId &&
      target.some((region) => intersect(observation, region)) &&
      shiftYears(observation.endedAt ?? date, years) > date,
  );
  for (const seen of grouped(recent, (observation) => observation.crop.id)) {
    const share = coveredShare(seen, target);
    if (share < LEAST_SHARE) continue;
    crops.add(seen[0].crop.id);
    const [lastSeen] = seen
      .map((observation) => observation.endedAt ?? observation.lastDate)
      .sort()
      .reverse();
    const named = sharedName(seen);
    reasons.push({
      code: 'suggestions.rotationInterval',
      crop: named,
      values: { years, crop: cropLabel(named), date: lastSeen, percent: Math.round(share * FULL_PERCENT) },
      caution: true,
      sourceIds: [...new Set(seen.map((observation) => observation.recordId))],
    });
  }
  return { crops, reasons };
}

// What the rules say of `crop` after one earlier vegetable.
function ruleFinding(
  references: ReferenceTablesWithCrops | null,
  crop: CropSnapshot,
  { observation, overlapCm2 }: GroundShare,
): Finding | undefined {
  const result = rotationAdvice(crop, observation.crop, references?.rotation_rules ?? []);
  if (result.relationship === 'unknown') return undefined;
  const values = { crop: cropLabel(observation.crop) };
  if (result.automatic) {
    const family = crop.familyName || observation.crop.familyName;
    const reason: SuggestionReason = {
      code: 'suggestions.rotationFamily',
      family: crop,
      crop: observation.crop,
      values: { ...values, family },
      caution: true,
      sourceIds: [observation.recordId],
    };
    return { reason, overlapCm2 };
  }
  const notes = result.rules
    .map((rule) => rule.notes)
    .filter(Boolean)
    .join(' ');
  const reason: SuggestionReason = {
    code: result.relationship === 'avoid_after' ? 'suggestions.rotationAvoid' : 'suggestions.rotationGood',
    crop: observation.crop,
    values: { ...values, notes },
    caution: result.relationship === 'avoid_after',
    sourceIds: [...result.rules.map((rule) => rule.id), observation.recordId],
  };
  return { reason, overlapCm2 };
}

// What a green manure says of `crop`: a rule in its favour, or a note for a crop of its own
// family, where the family asks for one.
function manureFinding(
  references: ReferenceTablesWithCrops | null,
  crop: CropSnapshot,
  share: GroundShare,
): Finding | undefined {
  const finding = ruleFinding(references, crop, share);
  const { observation, overlapCm2 } = share;
  if (finding?.reason.code === 'suggestions.rotationGood') {
    const { crop: _named, values, ...reason } = finding.reason;
    return {
      overlapCm2,
      reason: { ...reason, code: 'suggestions.manureGood', values: { notes: values?.notes ?? '' } },
    };
  }
  if (observation.crop.familyId !== crop.familyId || !manureNoted(references, observation.crop.familyId))
    return undefined;
  const reason: SuggestionReason = {
    code: 'suggestions.manureFamily',
    family: crop,
    values: { family: crop.familyName },
    note: true,
    sourceIds: [observation.recordId],
  };
  return { reason, overlapCm2 };
}

// Whether the catalogue says of a family that its green manure is noted before its own crops.
// Without the reference tables nothing says so, as no other rule is known then.
function manureNoted(references: ReferenceTablesWithCrops | null, familyId: string): boolean {
  return !!references?.plantCatalogue.families.some((family) => family.id === familyId && family.greenManureNote);
}

// The reasons of the crops that covered enough ground, each once, with the part they covered.
function enoughGround(findings: readonly Finding[], target: readonly RectCm[]): SuggestionReason[] {
  const whole = surfaceCm2(target);
  const same = ({ reason }: Finding) => JSON.stringify([reason.code, reason.crop?.id, reason.values?.notes]);
  return grouped(findings, same).flatMap((group) => {
    const share = Math.min(1, group.reduce((sum, finding) => sum + finding.overlapCm2, 0) / whole);
    if (share < LEAST_SHARE) return [];
    const [{ reason }] = group;
    const sourceIds = [...new Set(group.flatMap((finding) => finding.reason.sourceIds ?? []))];
    return [{ ...reason, sourceIds, values: { ...reason.values, percent: Math.round(share * FULL_PERCENT) } }];
  });
}

function surfaceCm2(regions: readonly RectCm[]): number {
  return regions.reduce((sum, region) => sum + areaCm2(region), 0);
}
