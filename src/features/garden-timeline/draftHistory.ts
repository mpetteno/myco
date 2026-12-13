import { useEffect, useMemo, useState } from 'react';

import { areaPlanFromBed, savedMulchPlan } from '@/features/area-editor/areaPlan';
import type { BedAreaPlan } from '@/features/area-editor/areaPlan';
import type { Bed, BedBounds } from '@/features/beds/bed';
import type { GardenEventSnapshot } from '@/features/history/gardenHistory';
import { loadSuggestionHistory } from '@/features/history/historyRepository';
import { plantSelectionKey } from '@/features/planting/plantingPlan';
import { isSeedbedOnlyActivity } from '@/features/seedbed/recordedSeedbed';
import { groundHistory, intersection, precedingCrops, subtract } from '@/features/suggestions/groundHistory';
import type { GroundObservation } from '@/features/suggestions/groundHistory';
import type { WorkEntry } from '@/features/work-calendar/workModel';

import { latestRecorded } from './gardenTimeline';

export type DraftHistoryScope =
  | { kind: 'garden' }
  | { kind: 'bed'; bed: Bed; plan?: BedAreaPlan; areaId?: string }
  | { kind: 'seedbed' };

export function useDraftHistory(gardenId: string, revision: string, enabled: boolean, today: string) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ key: string; snapshots?: GardenEventSnapshot[] }>();
  const key = JSON.stringify([gardenId, revision, attempt]);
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
  return { ground, error: result?.key === key && !ground, retry: () => setAttempt((value) => value + 1) };
}

export type RecordedGround = NonNullable<ReturnType<typeof useDraftHistory>['ground']>;

function cropsByLastObservation(observations: GroundObservation[]) {
  const crops = new Map<string, GroundObservation>();
  for (const observation of [...observations].sort(
    (a, b) => b.lastDate.localeCompare(a.lastDate) || b.order - a.order,
  )) {
    const key = plantSelectionKey(observation.plant);
    if (!crops.has(key)) crops.set(key, observation);
  }
  return [...crops.values()];
}

export function describeGround(ground: RecordedGround, bounds: BedBounds[], includePrevious: boolean) {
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

export function draftBedAreas(bed: Bed, plan = areaPlanFromBed(bed)) {
  let remainder: BedBounds[] = [bed];
  const areas = plan.areas.map((area) => {
    const bounds = { ...area, xCm: area.xCm + bed.xCm, yCm: area.yCm + bed.yCm };
    remainder = remainder.flatMap((part) => subtract(part, bounds));
    return { area, bounds };
  });
  return { areas, remainder };
}

export function completedDraftWork(entries: WorkEntry[], today: string, bedId?: string, areaId?: string) {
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
