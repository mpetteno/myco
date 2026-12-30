/*
 * What the advice on a base dressing starts from: the areas an activity prepares, and what the
 * garden's history says of their ground, which is followed by position and never by bed or area
 * id. What was spread in the last twelve months counts against a dose as a share of its
 * material's full dose; what was spread before is only shown. See docs/activities.md, "Base
 * dressing".
 */

import { areaCrops } from '@/domain/advice/groundHistory';
import type { MulchRole } from '@/domain/catalogue/mulchCatalogue';
import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import { areaPlanFromBed, mulchedAreas } from '@/domain/layout/areaPlan';
import type { PlanArea } from '@/domain/layout/areaPlan';
import type { Bed } from '@/domain/layout/bed';
import type { CropSnapshot } from '@/domain/layout/cropSnapshot';
import { cropSelectionKey } from '@/domain/layout/cropSnapshot';
import type { RectCm } from '@/domain/layout/geometry';
import { areaCm2, intersect } from '@/domain/layout/geometry';
import { absoluteFootprint } from '@/domain/layout/groundWork';
import { patternComponents } from '@/domain/layout/rowPattern';
import { compareRecords } from '@/domain/records/records';
import type { RecordWithScene } from '@/domain/records/records';
import { CM2_PER_M2 } from '@/shared/units/area';
import { shiftYears } from '@/shared/units/days';

import type { ListedActivity } from './activities';
import type { ActivityChange, ActivityProposal } from './activityProposals';
import type { NumberedArea, SpreadAmendment } from './amendments';

/** The areas an activity prepares, with the numbers they have in their bed. */
export type AmendmentScope = {
  readonly bed: Bed;
  readonly areas: readonly { readonly area: PlanArea; readonly number: number }[];
};

/** A material spread on a day. */
export type PastDressing = { readonly date: string; readonly line: SpreadAmendment };

/** What the history says of the ground. */
export type DressingHistory = {
  /** What was spread, newest first. */
  readonly spread: readonly PastDressing[];
  /** The ground the latest record shows under a mulch that feeds it. */
  readonly organicCover: readonly RectCm[];
};

/** A material spread on some ground: how much of it went there, and whether it still counts against a dose. */
export type DressingOnGround = PastDressing & { readonly grams: number; readonly counted: boolean };

// The materials that leave organic matter on the ground, known by their role, whatever their names.
const organicCoverRoles: readonly MulchRole[] = ['compost', 'green_manure_cuttings'];

/** The areas an activity prepares: those a dressing names, those of a new bed, or the new and changed ones. */
export function preparationAmendmentScope(
  garden: GardenDocument,
  activity: ActivityProposal,
): AmendmentScope | undefined {
  const bed = garden.beds.find((bed) => bed.id === activity.bedId);
  const { dressedAreas } = activity;
  if (bed && dressedAreas)
    return { bed, areas: numberedAreas(bed).filter(({ area }) => dressedAreas.includes(area.id)) };
  if (!bed || activity.type !== 'layout') return undefined;
  const { newBed, areasChanged } = preparedGround(activity.changes, bed.id);
  if (!newBed && !areasChanged.size) return undefined;

  const wholeBed = !activity.areaId && newBed;
  const areas = numberedAreas(bed).filter(({ area }) =>
    activity.areaId ? area.id === activity.areaId : wholeBed || areasChanged.has(area.id),
  );
  return wholeBed || areas.length ? { bed, areas } : undefined;
}

/** The ground of a bed that layout changes prepare: all of it when the bed is new, else the new and changed areas. */
export function preparedGround(
  changes: readonly ActivityChange[] = [],
  bedId: string,
): { readonly newBed: boolean; readonly areasChanged: ReadonlySet<string> } {
  const own = changes.filter((change) => change.bed === bedId);
  return {
    newBed: own.some((change) => change.facet === 'bed' && change.before == null && change.after != null),
    areasChanged: new Set(
      own.flatMap(({ area, facet, after }) =>
        area && (facet === 'prepare-area' || (facet === 'area' && after != null)) ? [area] : [],
      ),
    ),
  };
}

/** The areas of a bed, each with its number. */
export function numberedAreas(bed: Bed): AmendmentScope['areas'] {
  return areaPlanFromBed(bed).areas.map((area, index) => ({ area, number: index + 1 }));
}

/** The areas of the bed `bedId` of a garden, as a material names them; none without the bed. */
export function bedAreas(garden: GardenDocument | undefined, bedId: string): readonly NumberedArea[] {
  const bed = garden?.beds.find((item) => item.id === bedId);
  return bed ? numberedAreas(bed).map(({ area, number }) => ({ id: area.id, number })) : [];
}

/** The crops of an area once each, whether planted yet or not; a green manure is not fed. */
export function fedCrops(area: PlanArea): CropSnapshot[] {
  if (area.purpose !== 'crop') return [];
  const crops = area.kind === 'rows' ? patternComponents(area.pattern).map(({ crop }) => crop) : areaCrops(area);
  return [...new Map(crops.filter((crop) => crop.id).map((crop) => [cropSelectionKey(crop), crop])).values()];
}

/** What the garden's work and records say of its ground on `day`. */
export function dressingHistory(
  activities: readonly ListedActivity[],
  records: readonly RecordWithScene[],
  day: string,
): DressingHistory {
  const spread = activities
    .flatMap(({ completedDate, completedAmendments = [] }) =>
      completedDate && completedDate <= day ? completedAmendments.map((line) => ({ date: completedDate, line })) : [],
    )
    .sort((a, b) => b.date.localeCompare(a.date));
  const latest = records
    .filter((record) => record.date <= day)
    .sort(compareRecords)
    .at(-1);
  const organicCover = (latest?.scene.beds ?? []).flatMap((bed) =>
    mulchedAreas(bed.areaPlan)
      .filter((area) => area.mulch.some(({ material }) => material.role && organicCoverRoles.includes(material.role)))
      .map((area) => absoluteFootprint(bed, area)),
  );
  return { spread, organicCover };
}

/** What `history` put on `ground`, and whether it was within the twelve months before `day`. */
export function dressingsOn(ground: RectCm, { spread }: DressingHistory, day: string): DressingOnGround[] {
  const countedAfter = shiftYears(day, -1);
  return spread.flatMap(({ date, line }) => {
    const grams = gramsPerCm2(line) * sharedCm2(ground, line.ground);
    return grams > 0 ? [{ date, line, grams, counted: date > countedAfter }] : [];
  });
}

/** The share of a full dose that `ground` still has from what counts against a dose. */
export function dressedShare(ground: RectCm, dressings: readonly DressingOnGround[]): number {
  return dressings.reduce((sum, { line, grams, counted }) => {
    if (!counted || !line.fullDose) return sum;
    return sum + (grams / areaCm2(ground)) * (CM2_PER_M2 / line.fullDose);
  }, 0);
}

function gramsPerCm2({ grams, ground }: SpreadAmendment): number {
  const surface = ground.reduce((sum, rect) => sum + areaCm2(rect), 0);
  return surface > 0 ? grams / surface : 0;
}

function sharedCm2(ground: RectCm, others: readonly RectCm[]): number {
  return others.reduce((sum, other) => {
    const shared = intersect(ground, other);
    return shared ? sum + areaCm2(shared) : sum;
  }, 0);
}
