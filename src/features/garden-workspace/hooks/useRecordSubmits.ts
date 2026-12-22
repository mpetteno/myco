/*
 * What the dialogs on the calendar and the records save: a planned task done, a corrected
 * record, a revised or cancelled task, and a deleted record. Each is a change of the workspace
 * whose key names what it sends, and shows its result where the dialog was opened.
 */

import { documentOf } from '@/domain/activities/gardenTimeline';
import { isWorkOnlyCompletion } from '@/domain/activities/workModel';
import { isSeedbedOnlyActivity } from '@/domain/seedbed/recordedSeedbed';
import type { WorkspaceChange, WorkspaceState } from '@/features/garden-workspace/types/workspaceTypes';
import { cancelActivity, completeActivity, reviseActivity } from '@/features/records/api/activityRepository';
import { deleteRecord, saveRecord } from '@/features/records/api/recordCorrectionRepository';

import type { DialogChange, SubmitInput } from './useDraftSubmits';
import type { InspectionMoves } from './useInspectionMoves';

// The parts of the workspace this hook reads.
type Parts = Pick<
  WorkspaceState,
  | 'clearCorrection'
  | 'correctionRef'
  | 'eventRemoved'
  | 'eventSaved'
  | 'eventsNow'
  | 'fullSelectionClosed'
  | 'metadata'
  | 'taskChanged'
>;

export type RecordSubmits = {
  complete: DialogChange;
  correct: DialogChange;
  revise: DialogChange;
  deleteRecord: DialogChange;
};

/** Saves the dialogs on tasks and records. */
export function useRecordSubmits(ws: Parts, { showResult, showDate }: InspectionMoves): RecordSubmits {
  const { metadata, taskChanged } = ws;

  function complete({ action, event, actual }: SubmitInput): WorkspaceChange {
    const { task } = action;
    return {
      key: JSON.stringify(['complete', task?.id, task?.version, event, actual ?? null]),
      send: async ([requestId]) => {
        if (!task) return;
        const { task: completed, record } = await completeActivity(task, event, requestId, { actual });
        taskChanged(completed);
        const date = completed.completedDate ?? event.date;
        if (isSeedbedOnlyActivity(completed.activityType)) {
          showResult({ kind: 'seedbed', date, task: completed }, action.surface);
        } else if (isWorkOnlyCompletion(completed) || !record) {
          showResult({ kind: 'work', date, task: completed }, action.surface);
        } else showResult({ kind: 'recorded', date: record.date, event: record, task: completed }, action.surface);
      },
    };
  }

  function correct({ current, event }: SubmitInput): WorkspaceChange {
    const old = ws.correctionRef.current?.event;
    const document = documentOf(current);
    return {
      key: JSON.stringify(['correct', old?.id, old?.eventVersion, document, event]),
      send: async ([requestId]) => {
        if (!old) return;
        const recorded = await saveRecord(metadata.id, old, { document, details: event }, requestId);
        ws.clearCorrection();
        showResult({ kind: 'recorded', date: recorded.date, event: recorded });
        // The work on screen takes the new version at once, so it stays the latest record meanwhile.
        const listed = ws.eventsNow().find((item) => item.id === old.id);
        ws.eventSaved({ ...recorded, deleted: false, bedName: listed?.bedName });
      },
    };
  }

  function revise({ action, details }: SubmitInput): WorkspaceChange {
    const { task } = action;
    return {
      key: JSON.stringify([action.kind, task?.id, task?.version, details]),
      send: async ([requestId]) => {
        if (!task) return;
        const save = action.kind === 'cancel' ? cancelActivity : reviseActivity;
        const value = await save(task, details, requestId);
        taskChanged(value);
        showResult({ kind: 'planned', date: value.plannedDate, task: value }, action.surface);
      },
    };
  }

  function submitDelete({ action, current }: SubmitInput): WorkspaceChange {
    const { record } = action;
    return {
      key: JSON.stringify(['delete record', record?.id, record?.eventVersion]),
      send: async ([requestId]) => {
        if (!record) return;
        await deleteRecord(current.id, record.id, record.eventVersion, requestId);
        if (action.surface === 'full') ws.fullSelectionClosed();
        // A refresh may have landed during the delete: start from the events stored now, not those of the submit.
        ws.eventRemoved(record.id);
        if (action.surface !== 'full') showDate(action.date, ws.eventsNow());
      },
    };
  }

  return { complete, correct, revise, deleteRecord: submitDelete };
}
