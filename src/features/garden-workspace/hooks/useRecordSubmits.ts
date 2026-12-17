/*
 * What the dialogs on the calendar and the records save: a planned task done, a corrected
 * record, a revised or cancelled task, and a deleted record. Each shows its result where
 * the dialog was opened.
 */

import { documentOf } from '@/domain/activities/gardenTimeline';
import { isWorkOnlyCompletion } from '@/domain/activities/workModel';
import type { WorkEvent } from '@/domain/activities/workModel';
import { isSeedbedOnlyActivity } from '@/domain/seedbed/recordedSeedbed';
import type { Workspace } from '@/features/garden-workspace/types/workspaceTypes';
import { cancelActivity, completeActivity, reviseActivity } from '@/features/records/api/activityRepository';
import { deleteRecord, saveRecord } from '@/features/records/api/recordCorrectionRepository';
import { loadRecord } from '@/features/records/api/recordRepository';

import type { SubmitInput } from './useDraftSubmits';
import type { InspectionMoves } from './useInspectionMoves';

export type RecordSubmits = {
  complete: (input: SubmitInput) => Promise<void>;
  correct: (input: SubmitInput) => Promise<void>;
  revise: (input: SubmitInput) => Promise<void>;
  deleteRecord: (input: SubmitInput) => Promise<void>;
};

/** Saves the dialogs on tasks and records. */
export function useRecordSubmits(ws: Workspace, { showResult, showDate }: InspectionMoves): RecordSubmits {
  const { metadata, token, setTasks } = ws;

  async function complete({ action, current, event, actual, requestKey }: SubmitInput) {
    if (!action.task) return;
    const completed = await completeActivity(action.task, event, token(requestKey), { actual });
    setTasks((previous) => previous.map((item) => (item.id === completed.id ? completed : item)));
    if (isSeedbedOnlyActivity(completed.activityType)) {
      showResult({ kind: 'seedbed', date: completed.completedDate ?? event.date, task: completed }, action.surface);
    } else if (isWorkOnlyCompletion(completed)) {
      showResult({ kind: 'work', date: completed.completedDate ?? event.date, task: completed }, action.surface);
    } else
      try {
        const recorded = await loadRecord(current.id, completed.completionEventId!);
        showResult({ kind: 'recorded', date: recorded.date, event: recorded, task: completed }, action.surface);
      } catch (problem) {
        ws.fail(problem);
        showResult({ kind: 'planned', date: completed.plannedDate, task: completed }, action.surface);
      }
  }

  async function correct({ current, event, requestKey }: SubmitInput) {
    const old = ws.correctionRef.current?.event;
    if (!old) return;
    const recorded = await saveRecord(
      metadata.id,
      {
        event: old,
        document: old.document,
        details: { date: old.date, title: old.title, notes: old.notes },
        kind: old.kind ?? 'layout',
        bedId: old.bedId,
      },
      { eventId: old.id, document: documentOf(current), details: event },
      token(requestKey),
    );
    ws.clearCorrection();
    showResult({ kind: 'recorded', date: recorded.date, event: recorded });
  }

  async function revise({ action, details, requestKey }: SubmitInput) {
    if (!action.task) return;
    const send = action.kind === 'cancel' ? cancelActivity : reviseActivity;
    const value = await send(action.task, details, token(requestKey));
    setTasks((previous) => previous.map((item) => (item.id === value.id ? value : item)));
    showResult({ kind: 'planned', date: value.plannedDate, task: value }, action.surface);
  }

  async function submitDelete({ action, current, requestKey }: SubmitInput) {
    if (!action.record) return;
    const deleted = action.record.id;
    await deleteRecord(current.id, deleted, action.record.eventVersion ?? 1, token(requestKey));
    if (action.surface === 'full') ws.setFullSelection(undefined);
    // A refresh may have landed during the delete: start from the events shown now, not those of the submit.
    const others = (values: readonly WorkEvent[]) => values.filter((value) => value.id !== deleted);
    ws.setEvents(others);
    if (action.surface !== 'full') showDate(action.date, others(ws.eventsNow()));
  }

  return { complete, correct, revise, deleteRecord: submitDelete };
}
