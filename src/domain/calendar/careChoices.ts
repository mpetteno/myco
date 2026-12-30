/*
 * The choices that put a row of care aside: skipping it this time, in each of its beds for the
 * crops it is for there, and not following it any more, for each of its crops. A care still to
 * come is skipped on its day, so that it comes back one interval after that.
 * See docs/activities.md, "Care after planting".
 */

import type { CareRow } from './careDue';
import type { NewCareMark } from './careMarks';

/** The marks that skip `row` this time. */
export function skippedMarks(row: Pick<CareRow, 'ruleId' | 'beds' | 'date'>, today: string): NewCareMark[] {
  const day = row.date > today ? row.date : today;
  return row.beds.flatMap((bed) =>
    bed.cropIds.map((cropId) => ({
      kind: 'skipped' as const,
      ruleId: row.ruleId,
      cropId,
      bedId: bed.id,
      areaIds: bed.areas.map(({ id }) => id),
      day,
    })),
  );
}

/** The marks that stop following the care of `row`, for each of its crops. */
export function notFollowedMarks(row: Pick<CareRow, 'ruleId' | 'crops'>): NewCareMark[] {
  return row.crops.map((crop) => ({ kind: 'not_followed' as const, ruleId: row.ruleId, cropId: crop.id }));
}
