/*
 * The advice on mulching a crop: the mulch rules it follows, and for a planting of it, the days
 * its mulch is laid. A sheet goes down in the week before the planting. A loose material waits
 * its days after it, one number after a transplant and another after a direct sowing when the
 * rule gives both, then for the months of the rule; it can be laid until the rule's last day,
 * the end of that season, or for as long as the crop stands when the rule names neither. A rule
 * that names neither form is timed as its mulch is laid: as a sheet when the layers are one.
 *
 * A crop that stands in an area without mulch is recalled in the care to do (careDue.ts) from the
 * first of those days, for an advised mulch laid loose: a sheet cannot go under plants that are
 * in. Skipping it once is enough, as it is laid once.
 * See docs/activities.md, "Advice on mulching".
 */

import type { DateRange } from '@/domain/advice/activityTiming';
import { followedCareRules } from '@/domain/catalogue/careRules';
import type { MulchForm } from '@/domain/catalogue/referenceOptions';
import type { CareRule } from '@/domain/catalogue/referenceTables';
import type { CropSnapshot } from '@/domain/layout/cropSnapshot';
import { DAYS_PER_WEEK, LAST_DAY, addDaysOrLast } from '@/shared/units/days';

import type { CareHistory } from './careOccurrence';
import { careSeasonDay, careSeasonEnd, careSeasonStart } from './careOccurrence';
import type { PlantingWay, StandingCrop } from './careStanding';

/** A crop as its mulch rules are looked up: with its family and its cultivar. */
export type MulchedCrop = Pick<CropSnapshot, 'id' | 'familyId' | 'cultivarId'>;

/** A planting a mulch is timed from: its day, and how the crop went in when that is known. */
export type MulchPlanting = { readonly day: string; readonly method?: PlantingWay };

/** The mulch rules a crop follows, as it has them: its own, else its crop's, else its family's; none it leaves out. */
export function mulchRulesOf(rules: readonly CareRule[], crop: MulchedCrop): CareRule[] {
  return followedCareRules(rules, crop).flatMap(({ rule }) => (rule.kind === 'mulch' ? [rule] : []));
}

/**
 * The days the mulch of a rule is laid for a planting; `laidAs` is what its layers are, for a
 * rule that names neither form. Nothing for a rule that says better without, for a sheet when the
 * planting is outside the rule's months, and when the first day in season comes after the rule's
 * last day.
 */
export function mulchDays(rule: CareRule, planting: MulchPlanting, laidAs?: MulchForm): DateRange | undefined {
  if (rule.mulch_advice === 'avoid') return undefined;
  if ((rule.mulch_form ?? laidAs) === 'sheet')
    return careSeasonDay(rule, planting.day) === planting.day
      ? { start: addDaysOrLast(planting.day, -DAYS_PER_WEEK), end: planting.day }
      : undefined;
  const sown = planting.method === 'direct_sowing' ? rule.sowing_start_days : null;
  const start = careSeasonDay(rule, addDaysOrLast(planting.day, sown ?? rule.start_days ?? 0));
  const ends = [
    rule.end_days == null ? undefined : addDaysOrLast(planting.day, rule.end_days),
    careSeasonEnd(rule, start),
  ];
  const end = ends.filter((day) => day !== undefined).sort()[0] ?? LAST_DAY;
  return start <= end ? { start, end } : undefined;
}

/**
 * The day from which a crop that stands without mulch is recalled to be mulched: before today
 * when it is due, later when it is to come. Nothing when its area has mulch, for a rule that is
 * not an advised loose mulch, once it was skipped since the planting, and once its days are over.
 * A crop no planting says the day of is recalled by the season of the rule alone.
 */
export function mulchReminderDay(
  rule: CareRule,
  standing: Pick<StandingCrop, 'planted' | 'method' | 'mulched'>,
  { today, handled }: Pick<CareHistory, 'today' | 'handled'>,
): string | undefined {
  if (standing.mulched || rule.mulch_advice !== 'advised' || rule.mulch_form === 'sheet') return undefined;
  const days = standing.planted
    ? mulchDays(rule, { day: standing.planted, method: standing.method })
    : seasonDays(rule, today);
  if (!days || today > days.end) return undefined;
  // A skip counts for the planting it was made in, or for the season it was made in.
  return handled && handled >= (standing.planted ?? days.start) ? undefined : days.start;
}

// The days of a rule with a season alone: the season today is in, or the next one.
function seasonDays(rule: CareRule, today: string): DateRange | undefined {
  const start = careSeasonStart(rule, today);
  const end = start && careSeasonEnd(rule, start);
  return start && end ? { start, end } : undefined;
}
