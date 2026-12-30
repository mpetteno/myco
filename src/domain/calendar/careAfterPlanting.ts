/*
 * The care a planting will ask for, before it is done: for the crops it puts in the ground, each
 * care rule they follow on the first day it comes once they are planted on a given day, and the
 * advice they follow. The days are those the care to do would give (careOccurrence.ts) with that
 * day as the planting day and nothing dealt with yet. The care of the planting day itself is a
 * line of the planting work (plantingDayCare.ts) and is left out, but not its second step. A care
 * done in two that comes later also says the day of its second step.
 * See docs/activities.md, "Care after planting".
 */

import { catalogueCareRules } from '@/domain/catalogue/careRules';
import type { CareRule, ReferenceTablesWithCrops } from '@/domain/catalogue/referenceTables';
import type { CropIdentity } from '@/domain/layout/cropSnapshot';

import { byCareRule } from './careDue';
import type { CareAdviceRow, CareStepNumber } from './careDue';
import { careThenDay, isCareAdvice, isPlantingDayCare, nextCareDay, plantingDayThenDay } from './careOccurrence';

/** A care to come: the rule as its crops follow it, its step, and the first day it is asked for. */
export type CareToCome = {
  readonly rule: CareRule;
  readonly step: CareStepNumber;
  readonly crops: readonly CropIdentity[];
  readonly date: string;
  /** The day of the second step, for a care done in two whose first is listed. */
  readonly secondDate?: string;
};

/** What crops planted on a day will ask for: the care with a day, by day, and the advice. */
export type CareAfterPlanting = { readonly toCome: readonly CareToCome[]; readonly advice: readonly CareAdviceRow[] };

/** The care `crops` will ask for once they are planted on `day`; nothing until the catalogue is read. */
export function careAfterPlanting(
  crops: readonly CropIdentity[],
  day: string,
  references: ReferenceTablesWithCrops | null,
): CareAfterPlanting {
  if (!references) return { toCome: [], advice: [] };
  const dated = new Map<string, CareToCome>();
  const advice = new Map<string, CareAdviceRow>();
  for (const crop of crops) {
    for (const { rule } of catalogueCareRules(references, crop)) {
      if (isCareAdvice(rule)) {
        advice.set(rule.id, withCrop(advice.get(rule.id) ?? { rule, crops: [] }, crop));
        continue;
      }
      // Planted together, the crops of a rule are asked for it on the same day.
      const coming = firstComing(rule, day);
      if (coming) dated.set(rule.id, withCrop(dated.get(rule.id) ?? { rule, crops: [], ...coming }, crop));
    }
  }
  return {
    toCome: [...dated.values()].sort((a, b) => a.date.localeCompare(b.date) || byCareRule(a.rule, b.rule)),
    advice: [...advice.values()].sort((a, b) => byCareRule(a.rule, b.rule)),
  };
}

// The first care of `rule` after a planting on `day`, with its step: of a care of the planting day,
// the second step alone, as the first is work of that day.
function firstComing(rule: CareRule, day: string): Pick<CareToCome, 'step' | 'date' | 'secondDate'> | undefined {
  const history = { today: day, planted: day };
  if (rule.then_name && isPlantingDayCare(rule)) {
    const date = plantingDayThenDay(rule, history);
    return date ? { step: 2, date } : undefined;
  }
  const date = nextCareDay(rule, history);
  if (!date) return undefined;
  return { step: 1, date, ...(rule.then_name ? { secondDate: careThenDay(rule, date) } : {}) };
}

const withCrop = <Row extends { readonly crops: readonly CropIdentity[] }>(row: Row, crop: CropIdentity): Row => ({
  ...row,
  crops: [...row.crops, crop],
});
