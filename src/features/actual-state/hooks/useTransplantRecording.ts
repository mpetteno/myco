/*
 * A planned transplant being recorded as done: the positions actually planted, and how many of
 * those plants came from the seedbed when the plan mixed home-grown and bought plants.
 */

import { useMemo, useState } from 'react';

import type { PlannedTask } from '@/domain/activities/gardenTimeline';
import { homeGrownCount, transplantArea } from '@/domain/activities/transplantPositions';
import type { TransplantArea, TransplantBatch } from '@/domain/activities/transplantPositions';
import type { SavedGarden } from '@/domain/gardens/gardenDocument';

export type TransplantRecording = {
  readonly batch?: TransplantBatch;
  readonly layout?: TransplantArea;
  readonly positions: readonly string[];
  /** Whether the plan mixed home-grown and bought plants, so the split is asked for. */
  readonly sourceSplit: boolean;
  readonly plannedHomeGrown: number;
  /** The home-grown count as typed. */
  readonly homeGrownText: string;
  /** The home-grown count, NaN while the field is empty. */
  readonly homeGrown: number;
  readonly sourcesConfirmed: boolean;
  /** Whether the positions or the count differ from the plan. */
  readonly changed: boolean;
  readonly choosePositions: (next: readonly string[]) => void;
  readonly typeHomeGrown: (value: string) => void;
};

/** The transplant of `task` when it is being recorded as done, with nothing to record otherwise. */
export function useTransplantRecording(
  task: PlannedTask | undefined,
  garden: SavedGarden,
  recording: boolean,
): TransplantRecording {
  const batch = recording ? task?.transplantBatch : undefined;
  const [positions, setPositions] = useState<readonly string[]>(() => batch?.positions ?? []);
  const sourceSplit = batch?.seedbedCount !== undefined;
  const plannedHomeGrown = batch ? homeGrownCount(batch) : 0;
  const [homeGrownText, setHomeGrownText] = useState(String(plannedHomeGrown));
  const [sourcesConfirmed, setSourcesConfirmed] = useState(false);
  const layout = useMemo(
    () => (batch && task ? transplantArea(task.plannedSnapshot ?? garden, task) : undefined),
    [batch, task, garden],
  );
  const homeGrown = homeGrownText === '' ? NaN : Number(homeGrownText);

  // Planting every position keeps the planned split; a partial one asks again unless one source was planned.
  function choosePositions(next: readonly string[]) {
    setPositions(next);
    if (!batch || !sourceSplit) return;
    if (next.length === batch.positions.length) setHomeGrownText(String(plannedHomeGrown));
    else if (plannedHomeGrown === 0 || plannedHomeGrown === batch.positions.length)
      setHomeGrownText(String(plannedHomeGrown ? next.length : 0));
    else setHomeGrownText('');
    setSourcesConfirmed(false);
  }

  function typeHomeGrown(value: string) {
    setHomeGrownText(value);
    setSourcesConfirmed(true);
  }

  return {
    batch,
    layout,
    positions,
    sourceSplit,
    plannedHomeGrown,
    homeGrownText,
    homeGrown,
    sourcesConfirmed,
    changed: positions.length !== (batch?.positions.length ?? 0) || homeGrownText !== String(plannedHomeGrown),
    choosePositions,
    typeHomeGrown,
  };
}
