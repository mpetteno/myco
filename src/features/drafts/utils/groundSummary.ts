/*
 * What the History panel of a draft shows of a piece of ground: the crops recorded on it now and
 * before, its mulch, and the completed work. Crops and mulch are matched by position in the
 * garden, in cm, so they follow the ground under a bed that moved; completed work is matched by
 * bed id. See docs/actual-state.md, "Drafts: design and schedule".
 */

import { precedingCrops } from '@/domain/advice/groundHistory';
import type { GroundObservation } from '@/domain/advice/groundHistory';
import type { CalendarEntry } from '@/domain/calendar/calendarEntries';
import { areaPlanFromBed, mulchedAreas } from '@/domain/layout/areaPlan';
import type { Bed } from '@/domain/layout/bed';
import { cropSelectionKey } from '@/domain/layout/cropSnapshot';
import type { RectCm } from '@/domain/layout/geometry';
import { intersect, subtract } from '@/domain/layout/geometry';
import { isSeedbedOnlyActivity } from '@/domain/seedbed/recordedSeedbed';
import type { BedAreas, GroundSummary, RecordedGround } from '@/features/drafts/types/historyPanel';

export function describeGround(
  ground: RecordedGround,
  bounds: readonly RectCm[],
  { includePrevious }: { includePrevious: boolean },
): GroundSummary {
  const beds = ground.latest?.scene.beds ?? [];
  const overlaps = (area: RectCm) => bounds.some((target) => intersect(area, target));
  const mulch = beds.flatMap((bed) =>
    mulchedAreas(bed.areaPlan)
      .filter((area) => overlaps({ ...area, xCm: bed.xCm + area.xCm, yCm: bed.yCm + area.yCm }))
      .map((area) => ({ bedId: bed.id, ...area })),
  );
  const previous = includePrevious
    ? bounds.flatMap((target) => precedingCrops(ground.previous, target).crops.map((result) => result.observation))
    : [];
  return {
    recorded: beds.some(overlaps),
    current: cropsByLastObservation(ground.current.filter(overlaps)),
    previous: cropsByLastObservation(previous),
    mulch,
  };
}

export function draftBedAreas(bed: Bed, plan = areaPlanFromBed(bed)): BedAreas {
  let remainder: RectCm[] = [bed];
  const areas = plan.areas.map((area) => {
    const bounds = { ...area, xCm: area.xCm + bed.xCm, yCm: area.yCm + bed.yCm };
    remainder = remainder.flatMap((part) => subtract(part, bounds));
    return { area, bounds };
  });
  return { areas, remainder };
}

export function completedWorkFor(
  entries: readonly CalendarEntry[],
  today: string,
  bedId?: string,
  areaId?: string,
): CalendarEntry[] {
  return entries
    .filter(
      (entry) =>
        entry.status === 'completed' &&
        entry.date <= today &&
        !entry.historyRemoved &&
        entry.record?.status !== 'planned' &&
        !isSeedbedOnlyActivity(entry.activityType) &&
        (areaId
          ? entry.bedId === bedId && (entry.activity?.areaId ?? entry.record?.plantOutcome?.areaId) === areaId
          : !bedId || !entry.bedId || entry.bedId === bedId),
    )
    .reverse();
}

function cropsByLastObservation(observations: readonly GroundObservation[]) {
  const crops = new Map<string, GroundObservation>();
  for (const observation of [...observations].sort(
    (a, b) => b.lastDate.localeCompare(a.lastDate) || b.order - a.order,
  )) {
    const key = cropSelectionKey(observation.crop);
    if (!crops.has(key)) crops.set(key, observation);
  }
  return [...crops.values()];
}
