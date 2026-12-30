/*
 * The work a row of care becomes: one care activity for each of its beds, which names the rule
 * it carries out, the row's crops in that bed and the areas chosen there, planned for a day or
 * done on it. A top dressing can carry a material, with its amount for each bed: what its dose
 * comes to on the ground of the areas chosen, when the catalogue knows the dose.
 * See docs/activities.md, "Care after planting".
 */

import type { ActivityDetails } from '@/domain/activities/activities';
import { doseOnGround } from '@/domain/activities/amendmentAmounts';
import { materialLine } from '@/domain/activities/amendments';
import type { AmendmentToSpread, NamedMaterial } from '@/domain/activities/amendments';
import type { CareLink } from '@/domain/activities/careLink';
import { areaPlanFromBed } from '@/domain/layout/areaPlan';
import type { Bed } from '@/domain/layout/bed';

import type { CareRow } from './careDue';

/** What the person chose in one bed of the row: its areas, and the amount of the material for them. */
export type CareBedChoice = {
  readonly bedId: string;
  readonly areaIds: readonly string[];
  /** The material's amount for the bed, in grams; none without a material. */
  readonly grams?: number;
};

/** What the person chose for a row of care. */
export type CareWorkChoice = {
  readonly gardenId: string;
  readonly date: string;
  /** The name of the care and what the catalogue says to do, in the reader's language. */
  readonly title: string;
  readonly recap: string;
  readonly notes: string;
  readonly beds: readonly CareBedChoice[];
  readonly material?: NamedMaterial;
};

/** A care activity to add, which carries out a care rule. */
export type CareActivityToAdd = ActivityDetails & {
  readonly care: CareLink;
  readonly amendments?: readonly AmendmentToSpread[];
};

/** The activities of `row` as chosen: one for each bed with an area chosen, in the row's order. */
export function careActivities(
  row: Pick<CareRow, 'ruleId' | 'step' | 'beds'>,
  choice: CareWorkChoice,
): CareActivityToAdd[] {
  return row.beds.flatMap((bed) => {
    const chosen = choice.beds.find(({ bedId }) => bedId === bed.id);
    // In the order of the bed, whatever the order they were ticked in.
    const areaIds = bed.areas.map(({ id }) => id).filter((id) => chosen?.areaIds.includes(id));
    if (!chosen || !areaIds.length) return [];
    const amendments =
      choice.material && chosen.grams ? [materialLine(choice.material, chosen.grams, areaIds)] : undefined;
    return [
      {
        gardenId: choice.gardenId,
        bedId: bed.id,
        activityType: 'care' as const,
        plannedDate: choice.date,
        title: choice.title,
        notes: choice.notes,
        workRecap: choice.recap,
        workItems: [],
        care: {
          ruleId: row.ruleId,
          cropIds: bed.cropIds,
          areaIds,
          ...(row.step === 2 ? { step: 2 as const } : {}),
        },
        ...(amendments ? { amendments } : {}),
      },
    ];
  });
}

/** The second step of the care `activity` carries out, planned for `date` under its own name. */
export const careThenOn = (activity: CareActivityToAdd, date: string, title: string): CareActivityToAdd => ({
  ...activity,
  care: { ...activity.care, step: 2 },
  plannedDate: date,
  title,
  notes: '',
  amendments: undefined,
});

/** The same care planned again for another day, with the materials it had. */
export const careAgainOn = (activity: CareActivityToAdd, date: string): CareActivityToAdd => ({
  ...activity,
  plannedDate: date,
  notes: '',
});

/** The ground of the areas `areaIds` of the bed `bedId`, in square centimetres. */
export function careGroundCm2(beds: readonly Bed[], bedId: string, areaIds: readonly string[]): number {
  const bed = beds.find(({ id }) => id === bedId);
  if (!bed) return 0;
  return areaPlanFromBed(bed)
    .areas.filter(({ id }) => areaIds.includes(id))
    .reduce((sum, area) => sum + area.widthCm * area.lengthCm, 0);
}

/**
 * What a product's own dose comes to on that ground, in grams. Nothing for a category alone, or a
 * product that states no dose: the catalogue's usual doses are those of a base dressing.
 */
export function careAmount(
  material: Pick<NamedMaterial, 'product' | 'fullDose'> | undefined,
  groundCm2: number,
): number | undefined {
  return material?.product && material.fullDose !== undefined ? doseOnGround(material.fullDose, groundCm2) : undefined;
}
