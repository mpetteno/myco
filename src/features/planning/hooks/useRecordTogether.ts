/*
 * Chooses activities of a plan draft and records them as done on one day, all or none, from one
 * dialog. They are sent in the order they are done, so a bed is there before its plants; the one
 * the server stops at is named in the dialog. An activity that leaves the plan leaves the choice.
 */

import { useState } from 'react';

import { orderPlanActivities, orderWorkDone } from '@/domain/activities/activityOrder';
import { itemProposal } from '@/domain/activities/draftActivities';
import type { PlanItem } from '@/domain/activities/draftActivities';
import { planItemTitle } from '@/domain/activities/planReview';
import { recordableTogether } from '@/domain/activities/recordTogether';
import type { DraftPlanState } from '@/features/planning/types/draftPlan';
import { activityRefusal } from '@/features/planning/utils/activityRefusal';
import { refusedActivity } from '@/features/records/api/activityErrors';
import { recordDraftActivities } from '@/features/records/api/activityRepository';
import { dataError, toDataError } from '@/shared/errors/dataError';

import type { CalendarRows } from './useActivityAdoption';
import type { ActivityRecording } from './useRecording';

export type RecordTogether = {
  /** The activities that can be chosen: the id of each in the list, and its title. */
  readonly choosable: ReadonlyMap<string, string>;
  readonly chosen: ReadonlySet<string>;
  /** Adds activities to the choice, or takes them out of it. */
  readonly choose: (ids: readonly string[], options: { chosen: boolean }) => void;
  /** The activities chosen, as the plan lists them, while the dialog that records them is open. */
  readonly recording: readonly PlanItem[] | undefined;
  readonly open: () => void;
  readonly close: () => void;
  /** Records the chosen activities as done on `date`. A failure is thrown for the dialog to show. */
  readonly record: (date: string) => Promise<void>;
};

/** The activities chosen in the plan, and what records them together. */
export function useRecordTogether(
  plan: DraftPlanState,
  calendar: CalendarRows,
  refreshAfterRecording: ActivityRecording['refreshAfterRecording'],
): RecordTogether {
  const { source, review, garden, disabled, needsDraftSave } = plan;
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const [dialogOpen, setDialogOpen] = useState(false);
  const title = (item: PlanItem) => planItemTitle(item, { garden, base: review.base });
  const needed = plan.groups.filter(({ id }) => !plan.unneeded.has(id));
  // A transplant whose positions are being changed is recorded once they are saved.
  const items = recordableTogether(needed, plan.relatedById, plan.positionPlans).filter(
    ({ item }) => !plan.scheduledEdits[item.id],
  );
  // In the order of the list, which the work of one kind keeps in the history.
  const chosen = orderPlanActivities(
    items.filter(({ id }) => ticked.has(id)).map(({ item }) => item),
    itemProposal,
    { garden, base: review.base },
  );

  function choose(ids: readonly string[], { chosen: add }: { chosen: boolean }) {
    const others = [...ticked].filter((id) => !ids.includes(id));
    setTicked(new Set(add ? [...others, ...ids] : others));
  }

  async function record(date: string) {
    if (needsDraftSave || !chosen.length) return;
    const ordered = orderWorkDone(chosen, itemProposal);
    for (const item of ordered) {
      const row = item.kind === 'draft' ? { ...item.row, plannedDate: date } : undefined;
      const problem = row && calendar.rowProblemKey(row, new Set(), { recordingDone: true });
      if (row && problem) throw activityRefusal(title(item), dataError(problem));
    }
    const work = ordered.map((item) =>
      item.kind === 'draft' ? calendar.rowPayload(item.row) : { activityId: item.id },
    );
    const key = JSON.stringify(['record-together', source.version, review.baseId, review.baseVersion, date, work]);
    const adopted = await plan
      .attempt(async () => {
        const recorded = await plan.request(key, (id) => recordDraftActivities({ source, review }, { work, date }, id));
        setDialogOpen(false);
        setTicked(new Set());
        // The rows first, as each takes the activity at its own place.
        const done = ordered.map((item, index) => ({ item, activity: recorded[index] }));
        const rows = done.flatMap(({ item, activity }) => (item.kind === 'draft' ? [{ row: item.row, activity }] : []));
        const scheduled = done.filter(({ item }) => item.kind !== 'draft');
        return await calendar.adoptActivities(
          rows.map(({ row }) => row),
          [...rows, ...scheduled].map(({ activity }) => activity),
          { close: false },
        );
      })
      .catch((problem: unknown) => {
        const failure = toDataError(problem);
        // The dialog says why; the plan behind it offers to reload when it is out of date.
        if (failure.kind === 'conflict') plan.fail(failure);
        const refused = ordered[refusedActivity(failure)];
        throw refused && failure.kind !== 'conflict' ? activityRefusal(title(refused), failure) : failure;
      });
    if (adopted) await refreshAfterRecording(adopted);
  }

  return {
    choosable: new Map(items.map(({ id, item }) => [id, title(item)])),
    chosen: new Set(items.flatMap(({ id }) => (ticked.has(id) ? [id] : []))),
    choose,
    recording: dialogOpen && chosen.length ? chosen : undefined,
    open: () => {
      if (disabled || needsDraftSave || !chosen.length) return;
      plan.clearFailure();
      setDialogOpen(true);
    },
    close: () => setDialogOpen(false),
    record,
  };
}
