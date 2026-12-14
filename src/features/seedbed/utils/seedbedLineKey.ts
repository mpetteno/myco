/* A stable key for a line of a seedbed plan: its plant and the bed areas it is grown for. */

import { plantSelectionKey } from '@/domain/layout/plantingPlan';
import type { SeedbedPlanLine } from '@/domain/seedbed/recordedSeedbed';

/** A line is known by its crop and the areas it is for, never by its counts, which change while they are typed. */
export const seedbedLineKey = (line: SeedbedPlanLine): string =>
  JSON.stringify([plantSelectionKey(line.plant), ...line.sources.map((source) => [source.bedId, source.areaId])]);
