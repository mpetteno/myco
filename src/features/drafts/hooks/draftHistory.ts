/*
 * What the History panel of a draft shows: the latest record, the crops recorded on a piece of
 * ground now and before, its mulch, and the completed work. Crops and mulch are matched by
 * position in the garden, in cm, so they follow the ground under a bed that moved; completed
 * work is matched by bed id. See docs/history.md, "Drafts: design and schedule".
 */

import { useEffect, useMemo, useState } from 'react';

import { latestRecorded } from '@/domain/activities/gardenTimeline';
import type { WorkEntry } from '@/domain/activities/workModel';
import { groundHistory, intersection, precedingCrops, subtract } from '@/domain/advice/groundHistory';
import type { GroundObservation } from '@/domain/advice/groundHistory';
import type { PlanArea, BedAreaPlan } from '@/domain/layout/areaPlan';
import { areaPlanFromBed, savedMulchPlan } from '@/domain/layout/areaPlan';
import type { Bed, BedBounds } from '@/domain/layout/bed';
import type { MulchArea } from '@/domain/layout/mulchPlan';
import { plantSelectionKey } from '@/domain/layout/plantingPlan';
import type { GardenEventSnapshot } from '@/domain/records/gardenHistory';
import { isSeedbedOnlyActivity } from '@/domain/seedbed/recordedSeedbed';
import { loadSuggestionHistory } from '@/features/actual-state/api/historyRepository';

export type DraftHistoryScope =
  | { kind: 'garden' }
  | { kind: 'bed'; bed: Bed; plan?: BedAreaPlan; areaId?: string }
  | { kind: 'seedbed' };

/** What is recorded on the ground: the latest recorded layout, the crops growing now and those before them. */
export type RecordedGround = {
  latest: GardenEventSnapshot | null;
  current: readonly GroundObservation[];
  previous: readonly GroundObservation[];
};

/** The recorded ground of a garden; `ground` is undefined while it loads and when loading failed. */
export type DraftHistory = { ground: RecordedGround | undefined; error: boolean; retry: () => void };

/** What is recorded on a piece of ground: whether a bed is there, its crops now and before, and its mulch. */
export type GroundSummary = {
  recorded: boolean;
  current: readonly GroundObservation[];
  previous: readonly GroundObservation[];
  mulch: readonly (MulchArea & { bedId: string })[];
};

export function useDraftHistory(gardenId: string, revision: string, enabled: boolean, today: string): DraftHistory {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ key: string; snapshots?: readonly GardenEventSnapshot[] }>();
  const key = JSON.stringify([gardenId, revision, attempt]);

  const snapshots = result?.key === key ? result.snapshots : undefined;
  const ground = useMemo(() => {
    if (!snapshots) return undefined;
    try {
      const latest = latestRecorded(snapshots, today);
      const observations = groundHistory(snapshots, today);
      return {
        latest,
        current: observations.filter((value) => !value.endedAt),
        previous: observations.filter((value) => value.endedAt),
      };
    } catch {
      return undefined;
    }
  }, [snapshots, today]);
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    void loadSuggestionHistory(gardenId).then(
      (snapshots) => {
        if (active) setResult({ key, snapshots });
      },
      () => {
        if (active) setResult({ key });
      },
    );
    return () => {
      active = false;
    };
  }, [enabled, gardenId, key]);
  return { ground, error: result?.key === key && !ground, retry: () => setAttempt((value) => value + 1) };
}

export function describeGround(
  ground: RecordedGround,
  bounds: readonly BedBounds[],
  { includePrevious }: { includePrevious: boolean },
): GroundSummary {
  const beds = ground.latest?.document.beds ?? [];
  const overlaps = (area: BedBounds) => bounds.some((target) => intersection(area, target));
  const mulch = beds.flatMap((bed) =>
    (savedMulchPlan(bed)?.areas ?? [])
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

export function draftBedAreas(
  bed: Bed,
  plan = areaPlanFromBed(bed),
): { areas: readonly { area: PlanArea; bounds: PlanArea }[]; remainder: readonly BedBounds[] } {
  let remainder: BedBounds[] = [bed];
  const areas = plan.areas.map((area) => {
    const bounds = { ...area, xCm: area.xCm + bed.xCm, yCm: area.yCm + bed.yCm };
    remainder = remainder.flatMap((part) => subtract(part, bounds));
    return { area, bounds };
  });
  return { areas, remainder };
}

export function completedDraftWork(
  entries: readonly WorkEntry[],
  today: string,
  bedId?: string,
  areaId?: string,
): WorkEntry[] {
  return entries
    .filter(
      (entry) =>
        entry.status === 'completed' &&
        entry.date <= today &&
        !entry.historyRemoved &&
        entry.event?.status !== 'planned' &&
        !isSeedbedOnlyActivity(entry.activityType) &&
        (areaId
          ? entry.bedId === bedId && (entry.task?.areaId ?? entry.event?.plantOutcome?.areaId) === areaId
          : !bedId || !entry.bedId || entry.bedId === bedId),
    )
    .reverse();
}

function cropsByLastObservation(observations: readonly GroundObservation[]) {
  const crops = new Map<string, GroundObservation>();
  for (const observation of [...observations].sort(
    (a, b) => b.lastDate.localeCompare(a.lastDate) || b.order - a.order,
  )) {
    const key = plantSelectionKey(observation.plant);
    if (!crops.has(key)) crops.set(key, observation);
  }
  return [...crops.values()];
}
