/*
 * What a piece of ground has had, as it is read before choosing what comes next: what was
 * there in each year, the families to keep away for a while and how much of the ground nothing
 * is known of. What is there now is left to the drawing. A crop counts from a tenth of the
 * ground. See docs/suggestions.md, "What was here".
 */

import { effectiveGuidance } from '@/domain/catalogue/cropGuidance';
import type { ReferenceTablesWithCrops } from '@/domain/catalogue/referenceTables';
import type { CropSnapshot } from '@/domain/layout/cropSnapshot';
import type { RectCm } from '@/domain/layout/geometry';
import { shiftYears, yearOf } from '@/shared/units/days';
import { FULL_PERCENT } from '@/shared/units/percent';

import { presentStay } from './groundHistory';
import type { GroundObservation } from './groundHistory';
import { coveredShare, grouped, LEAST_SHARE, precedingEvidence, sharedName } from './rotationReasons';

export type StoryCrop = { readonly crop: CropSnapshot; readonly greenManure: boolean };

export type StoryYear = { readonly year: string; readonly crops: readonly StoryCrop[] };

/** A family to keep off the ground: until a year, or else just for the next crop. */
export type FamilyToAvoid = { readonly family: CropSnapshot; readonly untilYear?: string };

export type GroundStory = {
  /** What is gone, the latest year first. */
  readonly before: readonly StoryYear[];
  readonly avoid: readonly FamilyToAvoid[];
  readonly unknownPercent: number;
};

/** What the story of a piece of ground is read with: the catalogue and the day. */
export type StorySources = { readonly references: ReferenceTablesWithCrops | null; readonly date: string };

export function groundStory(
  history: readonly GroundObservation[],
  target: readonly RectCm[],
  sources: StorySources,
): GroundStory {
  const ongoing = history.filter((observation) => !observation.endedAt);
  // What is there now is no part of what was, however long it has stayed.
  const stay = presentStay(
    history,
    target,
    cropsCovering(ongoing, target).map((entry) => entry.crop),
  );
  const gone = history.filter((observation) => observation.endedAt && !stay.has(observation));
  const whole = target.reduce((sum, region) => sum + region.widthCm * region.lengthCm, 0);
  const { unknownAreaCm2 } = precedingEvidence(history, target);
  return {
    before: years(gone, target),
    avoid: familiesToAvoid(history, target, sources),
    unknownPercent: whole ? Math.round((unknownAreaCm2 / whole) * FULL_PERCENT) : 0,
  };
}

// The crops of the observations that covered enough of the ground together, each once as a
// vegetable and once as a green manure.
function cropsCovering(observations: readonly GroundObservation[], target: readonly RectCm[]): StoryCrop[] {
  return grouped(observations, ({ crop, greenManure }) => JSON.stringify([crop.id, greenManure])).flatMap((seen) =>
    coveredShare(seen, target) < LEAST_SHARE ? [] : [{ crop: sharedName(seen), greenManure: seen[0].greenManure }],
  );
}

function years(gone: readonly GroundObservation[], target: readonly RectCm[]): StoryYear[] {
  return grouped(gone, (observation) => yearOf(observation.lastDate))
    .map((seen) => ({ year: yearOf(seen[0].lastDate), crops: cropsCovering(seen, target) }))
    .filter((year) => year.crops.length)
    .sort((a, b) => b.year.localeCompare(a.year));
}

// The families of the vegetables of this ground that are still to wait for, each for as long
// as the crops of it grown here ask, and the one grown last when they ask for no wait.
function familiesToAvoid(
  history: readonly GroundObservation[],
  target: readonly RectCm[],
  { references, date }: StorySources,
): FamilyToAvoid[] {
  const vegetables = history.filter((observation) => !observation.greenManure);
  const last = new Set(precedingEvidence(vegetables, target).crops.map(({ observation }) => observation.crop.familyId));
  return grouped(vegetables, (observation) => observation.crop.familyId).flatMap((seen): FamilyToAvoid[] => {
    const [{ crop: family }] = seen;
    if (!family.familyId || coveredShare(seen, target) < LEAST_SHARE) return [];
    const [free] = seen
      .flatMap((observation) => {
        const wait = askedWait(references, observation.crop);
        return wait ? [shiftYears(observation.endedAt ?? date, wait)] : [];
      })
      .sort()
      .reverse();
    if (!free) return last.has(family.familyId) ? [{ family }] : [];
    return free > date ? [{ family, untilYear: yearOf(free) }] : [];
  });
}

// The years a crop asks for before another of its family, none when the catalogue has no wait.
function askedWait(references: ReferenceTablesWithCrops | null, crop: CropSnapshot): number {
  return references ? (effectiveGuidance(references, crop.id, crop.cultivarId).rotation_years ?? 0) : 0;
}
