/*
 * When a draft activity should be done. Sowing, planting and transplanting take their days from
 * the regional calendar. Layout work and dressings are dated 10 to 15 days before the earliest transplant on the
 * ground it prepares, or before the earliest sowing in place when nothing is transplanted there.
 * See docs/suggestions.md, "Choosing an activity date".
 */

import { recommendActivityTiming, suggestedDay } from '@/domain/advice/activityTiming';
import type {
  ActivityTiming,
  DateRange,
  PlantingActivity,
  ReadinessConstraint,
  TimingCrop,
} from '@/domain/advice/activityTiming';
import { areaCrops } from '@/domain/advice/groundHistory';
import type { ReferenceTablesWithCrops } from '@/domain/catalogue/referenceTables';
import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import { areaPlanFromBed } from '@/domain/layout/areaPlan';
import { cropSelectionKey } from '@/domain/layout/cropSnapshot';
import { remainingInSeedbed } from '@/domain/seedbed/recordedSeedbed';
import type { SeedbedEvent } from '@/domain/seedbed/recordedSeedbed';
import { addDays } from '@/shared/units/days';

import { takesPlantsOut } from './activityOrder';
import { preparesGround } from './activityProposals';
import type { ActivityReview, ActivityProposal } from './activityProposals';
import { cropsSown } from './cropSowing';

// The ground is prepared ten to fifteen days before planting.
const PREPARATION_SHORTEST_LEAD_DAYS = 10;

const PREPARATION_LATEST_LEAD_DAYS = 15;

/** The first day an activity may fall on, and what else limits its date. */
export type TimingOptions = {
  readonly from: string;
  /** The windows a seedbed sowing must leave its plants ready in. */
  readonly readiness?: ReadinessConstraint;
  /** The only months the activity may fall in, as a green manure's sowing months. */
  readonly allowedMonths?: readonly number[];
};

export function plantingActivity(proposal: ActivityProposal): PlantingActivity | undefined {
  if (proposal.type === 'seedbed_sowing' || proposal.type === 'transplant') return proposal.type;
  const sown = proposal.type === 'planting' && !takesPlantsOut(proposal);
  return sown ? 'direct_sowing' : undefined;
}

export function activityCrops(garden: GardenDocument, proposal: ActivityProposal): TimingCrop[] {
  if (proposal.type === 'seedbed_sowing' || proposal.type === 'transplant')
    return proposal.seedbedLines?.map((line) => line.crop) ?? [];
  if (proposal.type !== 'planting') return [];
  const crops = garden.beds
    .filter((bed) => !proposal.bedId || proposal.bedId === bed.id)
    .flatMap((bed) =>
      areaPlanFromBed(bed)
        .areas.filter((area) => !proposal.areaId || proposal.areaId === area.id)
        .flatMap(areaCrops),
    );
  return [...cropsSown(proposal, crops)];
}

export function draftActivityTiming(
  garden: GardenDocument,
  proposal: ActivityProposal,
  references: ReferenceTablesWithCrops | null,
  { from, readiness, allowedMonths }: TimingOptions,
): ActivityTiming | undefined {
  const activity = plantingActivity(proposal);
  return activity
    ? recommendActivityTiming(
        { references, location: garden.location },
        { crops: activityCrops(garden, proposal), activity, from, readiness, allowedMonths },
      )
    : undefined;
}

export function windowTiming(window: DateRange, preferred = suggestedDay(window)): ActivityTiming {
  return { recommended: [window], suggestedDay: preferred, crops: [] };
}

export function preparationTiming(
  proposal: ActivityProposal,
  outdoor: readonly { activity: ActivityProposal; date: string }[],
  today: string,
): ActivityTiming | undefined {
  if (!preparesGround(proposal)) return undefined;
  const scopes: { bedId?: string | null; areaId: string | null }[] = (proposal.changes ?? [])
    .filter(
      (change) =>
        change.facet === 'area' || change.facet === 'prepare-area' || (change.facet === 'bed' && change.before == null),
    )
    .map((change) => ({ bedId: change.bed, areaId: change.area }));
  scopes.push(...(proposal.dressedAreas ?? []).map((areaId) => ({ bedId: proposal.bedId, areaId })));
  if (!scopes.length && proposal.bedId && !proposal.changes?.length)
    scopes.push({
      bedId: proposal.bedId,
      areaId: proposal.areaId ?? null,
    });
  const matching = outdoor.filter(({ activity }) =>
    scopes.some(
      (scope) =>
        scope.bedId === activity.bedId && (!scope.areaId || !activity.areaId || scope.areaId === activity.areaId),
    ),
  );
  const transplants = matching.filter(({ activity }) => activity.type === 'transplant');
  const date = (transplants.length ? transplants : matching)
    .map((anchor) => anchor.date)
    .filter(Boolean)
    .sort()[0];
  const window = date ? preparationWindow(date, today) : undefined;
  return window && windowTiming(window);
}

export function seedbedTiming(
  garden: GardenDocument,
  proposal: ActivityProposal,
  references: ReferenceTablesWithCrops | null,
  { from, readiness }: Omit<TimingOptions, 'allowedMonths'>,
): ActivityTiming | undefined {
  const timing = draftActivityTiming(garden, proposal, references, { from, readiness });
  if (
    !timing ||
    !readiness ||
    readiness.pending ||
    timing.issue !== 'incompleteWindow' ||
    timing.crops.some((crop) => crop.status !== 'unknown')
  )
    return timing;
  const start = readiness.windows
    .map((window) => window.start)
    .sort()
    .at(-1);
  const end = readiness.windows.map((window) => window.end).sort()[0];
  if (!start || !end || end < from || end < start) return { ...timing, issue: 'noReadinessOverlap' as const };
  return {
    ...timing,
    ...windowTiming({ start: start < from ? from : start, end }),
    crops: timing.crops,
    issue: undefined,
  };
}

export function needsGroundPreparation(review: ActivityReview, proposal: ActivityProposal): boolean {
  if (proposal.type !== 'planting' && proposal.type !== 'transplant') return false;
  return [...review.proposals, ...review.related.filter((activity) => activity.status === 'planned')].some(
    (activity) =>
      activity.type === 'layout' &&
      activity.changes?.some(
        (change) =>
          change.facet === 'garden' ||
          (change.bed === proposal.bedId && (!change.area || !proposal.areaId || change.area === proposal.areaId)),
      ),
  );
}

export function seedbedShortages(
  proposal: ActivityProposal,
  events: readonly SeedbedEvent[] | undefined,
  today: string,
): { crop: TimingCrop; needed: number; available: number }[] {
  if (proposal.type !== 'transplant' || !events || !proposal.seedbedLines?.length) return [];
  const balance = new Map(remainingInSeedbed(events, today).map((entry) => [entry.key, entry.count]));
  const needed = new Map<string, { crop: TimingCrop; needed: number }>();
  for (const { crop, planned } of proposal.seedbedLines) {
    const key = cropSelectionKey(crop);
    const previous = needed.get(key);
    needed.set(key, { crop, needed: planned + (previous?.needed ?? 0) });
  }
  return [...needed].flatMap(([key, crop]) => {
    const available = balance.get(key) ?? 0;
    return available < crop.needed ? [{ ...crop, available }] : [];
  });
}

// The days to prepare the ground for a planting on `planting`, from `today` on; none once they are past.
function preparationWindow(planting: string, today: string): DateRange | undefined {
  const earliest = addDays(planting, -PREPARATION_LATEST_LEAD_DAYS);
  const end = addDays(planting, -PREPARATION_SHORTEST_LEAD_DAYS);
  if (!earliest || !end || end < today) return undefined;
  return { start: today > earliest ? today : earliest, end };
}
