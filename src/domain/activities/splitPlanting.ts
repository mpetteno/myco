/*
 * A completed planting divided into turns: which plantings can be, the plants that stay as its first
 * turn, the draft whose area is then planted in turns, and the work it was. The other turns are
 * proposed by the review again. See docs/activities.md, "Divide a planting into turns".
 */

import { MIN_SUCCESSION_TURNS } from '@/domain/catalogue/referenceTables';
import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import type { AreaScope } from '@/domain/layout/areaPlan';
import { cropSelectionKey } from '@/domain/layout/cropSnapshot';
import { plantsByTurn } from '@/domain/layout/succession';
import type { Succession } from '@/domain/layout/succession';
import type { SeedbedLine } from '@/domain/seedbed/recordedSeedbed';
import { withTransplantLinks } from '@/domain/seedbed/seedbed';

import type { ActivityType } from './activities';
import { takesPlantsOut } from './activityOrder';
import type { ActivityProposal, RelatedActivity } from './activityProposals';
import type { WorkItem } from './activityWork';
import { plantedPositions, transplantArea } from './transplantPositions';
import type { TransplantArea } from './transplantPositions';
import { TRANSPLANT_STEP, TURN_STEP, lineStep, workItemKey, writtenItems } from './workItems';
import type { WorkLine } from './workItems';

// The lines of a planting are named by its type.
const PLANTING_STEP: ActivityType = 'planting';

// The steps whose lines put the crop in: those of a planting, and of a transplant whole or by turns.
const plantingSteps: readonly string[] = [PLANTING_STEP, TRANSPLANT_STEP, TURN_STEP];

/**
 * What a completed planting or transplant put in, when it can be divided: an area of one crop, laid out in the draft
 * as it stands in the garden, all planted at once with bought seedlings. Nothing for other work.
 */
export function wholePlanting(
  activity: RelatedActivity,
  garden: GardenDocument,
  base: GardenDocument,
): TransplantArea | undefined {
  const { type, status, completedTransplantPositions, completedTransplantSeedbedCount } = activity;
  const planted = status === 'completed' && (type === 'planting' || type === 'transplant') && !takesPlantsOut(activity);
  if (!planted || completedTransplantSeedbedCount) return undefined;
  const target = transplantArea(garden, activity);
  if (!target || target.area.pattern.kind !== 'single') return undefined;
  const count = target.points.length;
  const whole =
    count >= MIN_SUCCESSION_TURNS &&
    (completedTransplantPositions?.length ?? count) === count &&
    plantedPositions(target, transplantArea(base, activity)).length === count;
  return whole ? target : undefined;
}

/** The turns a planting divided by `succession` makes, each by the positions of its plants. */
export const dividedTurns = ({ area, points }: TransplantArea, succession: Succession): string[][] =>
  plantsByTurn(points, { ...area, succession }, succession.turns).map((plants) =>
    plants.map(({ positionId }) => positionId),
  );

/** The first turn of a divided planting as the plan would propose it, which gives it its title and its work. */
export function firstTurnProposal({ bedId, areaId }: AreaScope, line: SeedbedLine, of: number): ActivityProposal {
  const transplantCropKey = cropSelectionKey(line.crop);
  return { type: 'transplant', bedId, areaId, transplantCropKey, seedbedLines: [line], turn: { number: 1, of } };
}

/** The document whose area is planted in turns, with its crop transplanted. */
export function withAreaTurns<Document extends GardenDocument>(
  document: Document,
  { bedId, areaId }: AreaScope,
  succession: Succession,
): Document {
  const beds = document.beds.map((bed) =>
    bed.id === bedId && bed.areaPlan
      ? {
          ...bed,
          areaPlan: {
            ...bed.areaPlan,
            areas: bed.areaPlan.areas.map((area) =>
              area.id === areaId && area.kind === 'rows' ? { ...area, succession } : area,
            ),
          },
        }
      : bed,
  );
  return withTransplantLinks({ ...document, beds }, document.beds);
}

/** The work of a divided planting: the line of its first turn in place of those that planted it all, and its other lines. */
export function firstTurnWork(items: readonly WorkItem[], line: WorkLine): WorkItem[] {
  return [...writtenItems([line]), ...items.filter(({ id }) => !plantsCrop(workItemKey(id)))];
}

const plantsCrop = (key: string): boolean => plantingSteps.includes(lineStep(key));
