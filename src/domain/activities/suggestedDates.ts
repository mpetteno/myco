/*
 * The day suggested for each activity of a plan that has none, taken all at once. The plantings and
 * sowings outdoors get theirs first, as the seedbed sowings that supply them and the preparation of
 * their beds are timed from their days; the plan is then worked out again, until nothing more has a
 * suggestion. A transplant with no plants chosen, and a second activity of one card on the same day, get none.
 */

import { isPreparationActivity } from './activityTitle';
import { cutRowId } from './draftActivities';
import type { DraftActivity, PlanItem } from './draftActivities';
import { planView } from './planView';
import type { PlanView, PlanViewInput } from './planView';

/** Days by the id of the activity they are for. */
export type ActivityDates = ReadonlyMap<string, string>;

/** Whether an activity shown has no date and a day suggested for it. */
export function hasSuggestedDates(view: PlanView): boolean {
  return nextDates(view).size > 0;
}

/** The day suggested for every activity shown that has none, with those that follow from the others. */
export function suggestedDates(input: PlanViewInput): ActivityDates {
  const dates = new Map<string, string>();
  let { rows } = input;
  for (;;) {
    const next = nextDates(planView({ ...input, rows }));
    if (!next.size) return dates;
    for (const [id, day] of next) dates.set(id, day);
    rows = rowsWithDates(rows, next);
  }
}

/** The rows with each day of `dates` on its activity. The day of a cut is kept with its sowing. */
export function rowsWithDates(rows: readonly DraftActivity[], dates: ActivityDates): DraftActivity[] {
  return withDays(rows, (id) => dates.get(id));
}

/** The rows without the days of `dates`. An activity given another day since keeps it. */
export function rowsWithoutDates(rows: readonly DraftActivity[], dates: ActivityDates): DraftActivity[] {
  return withDays(rows, (id, day) => (day && dates.get(id) === day ? '' : undefined));
}

/** How many activities still have their day of `dates`. */
export function datesKept(rows: readonly DraftActivity[], dates: ActivityDates): number {
  return rows
    .flatMap((row) => [[row.id, row.plannedDate] as const, [cutRowId(row), row.greenManureDraft?.cutDate] as const])
    .filter(([id, day]) => day && dates.get(id) === day).length;
}

// The rows, and the cuts they carry, on the day `dayFor` gives; those it gives none stay as they are.
function withDays(rows: readonly DraftActivity[], dayFor: (id: string, day: string) => string | undefined) {
  return rows.map((row) => {
    const plannedDate = dayFor(row.id, row.plannedDate) ?? row.plannedDate;
    const cut = row.greenManureDraft;
    const cutDate = cut && (dayFor(cutRowId(row), cut.cutDate) ?? cut.cutDate);
    if (plannedDate === row.plannedDate && cutDate === cut?.cutDate) return row;
    return { ...row, plannedDate, ...(cut && { greenManureDraft: { ...cut, cutDate: cutDate ?? '' } }) };
  });
}

// The days to give now: outdoors first, and the activities timed from those once none is left.
function nextDates(view: PlanView): ActivityDates {
  const taken = new Set<string>();
  const undated = view.visibleRows.filter((row) => !row.plannedDate && canHaveDate(view, row));
  const daysOf = (rows: readonly DraftActivity[]) =>
    new Map(
      rows.flatMap((row) => {
        const day = view.timingFor(row)?.suggestedDay;
        if (!day) return [];
        const card = view.cardForItem.get(row.id) ?? view.sowingCardForItem.get(row.id);
        const place = JSON.stringify([card?.id ?? row.id, day]);
        if (taken.has(place) || card?.items.some((item) => item.kind !== 'cancelled' && dayOf(item) === day)) return [];
        taken.add(place);
        return [[row.id, day] as const];
      }),
    );
  const outdoors = daysOf(undated.filter((row) => !followsOthers(row)));
  return outdoors.size ? outdoors : daysOf(undated.filter(followsOthers));
}

function canHaveDate({ positionPlans }: PlanView, { id, activityType }: DraftActivity): boolean {
  return activityType !== 'transplant' || !!positionPlans.get(id)?.batch.positions.length;
}

// Timed from the days of the plantings: the preparation of a bed and the sowings of the seedbed.
const followsOthers = ({ activityType }: DraftActivity): boolean =>
  isPreparationActivity(activityType) || activityType === 'seedbed_sowing';

const dayOf = (item: PlanItem): string =>
  item.kind === 'draft' ? item.row.plannedDate : (item.activity.completedDate ?? item.activity.date);
