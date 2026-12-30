/*
 * What the dialogs on the calendar and the records save: work added without a draft, a planned activity done, a corrected
 * record, a revised, cancelled or deleted activity, a deleted record, and a completed activity undone. Each is a change of the
 * workspace whose key names what it sends, and shows its result where the dialog was opened.
 */

import { isWorkOnlyCompletion } from '@/domain/activities/activities';
import { combineWork } from '@/domain/calendar/calendarEntries';
import { documentOf } from '@/domain/gardens/gardenDocument';
import { isSeedbedOnlyActivity } from '@/domain/seedbed/recordedSeedbed';
import type { WorkspaceChange, WorkspaceState } from '@/features/garden-workspace/types/workspaceTypes';
import { deleteActivity } from '@/features/records/api/activityDeletionRepository';
import {
  addActivity,
  cancelActivity,
  completeActivity,
  reviseActivity,
} from '@/features/records/api/activityRepository';
import { undoActivity } from '@/features/records/api/completedActivityRepository';
import { workPhotosKey } from '@/features/records/api/queries';
import { deleteRecord, saveRecord } from '@/features/records/api/recordCorrectionRepository';

import type { ActualStateMoves } from './useActualStateMoves';
import type { DialogChange, SubmitInput } from './useDraftSubmits';

// The parts of the workspace this hook reads.
type Parts = Pick<
  WorkspaceState,
  | 'now'
  | 'recordRemoved'
  | 'recordSaved'
  | 'recordsNow'
  | 'activityRemoved'
  | 'fullCalendarSelectionClosed'
  | 'garden'
  | 'activitiesSaved'
  | 'activityChanged'
  | 'send'
  | 'today'
>;

export type RecordSubmits = {
  add: DialogChange;
  complete: DialogChange;
  correct: DialogChange;
  revise: DialogChange;
  deleteRecord: DialogChange;
  /** Undoes the completed activity of the open action. */
  undo: (input: Pick<SubmitInput, 'action'>) => WorkspaceChange;
  /** Deletes the planned or cancelled activity of the open action. */
  deleteActivity: (input: Pick<SubmitInput, 'action'>) => WorkspaceChange;
};

/** Saves the dialogs on activities and records. */
export function useRecordSubmits(workspace: Parts, { showResult, showDate }: ActualStateMoves): RecordSubmits {
  const { garden, activityChanged } = workspace;

  function add({ action, details, recordDetails, done = false, amendments }: SubmitInput): WorkspaceChange {
    const { photoPaths } = recordDetails;
    return {
      key: JSON.stringify(['add', details, done, photoPaths, amendments ?? null]),
      send: async ([requestId]) => {
        const activity = await addActivity(
          { details: amendments ? { ...details, amendments } : details, done, photoPaths },
          requestId,
        );
        workspace.activitiesSaved([activity]);
        for (const entry of combineWork([activity], [], workspace.today)) action.onAdded?.(entry);
      },
    };
  }

  function complete({ action, recordDetails, actual, amendments }: SubmitInput): WorkspaceChange {
    const { activity } = action;
    return {
      key: JSON.stringify([
        'complete',
        activity?.id,
        activity?.version,
        recordDetails,
        actual ?? null,
        amendments ?? null,
      ]),
      send: async ([requestId]) => {
        if (!activity) return;
        const { activity: completed, record: saved } = await completeActivity(activity, recordDetails, requestId, {
          actual,
          amendments,
        });
        activityChanged(completed);
        const date = completed.completedDate ?? recordDetails.date;
        if (isSeedbedOnlyActivity(completed.activityType)) {
          showResult({ kind: 'seedbed', date, activity: completed }, action.surface);
        } else if (isWorkOnlyCompletion(completed) || !saved) {
          showResult({ kind: 'work', date, activity: completed }, action.surface);
        } else showResult({ kind: 'recorded', date: saved.date, record: saved, activity: completed }, action.surface);
      },
    };
  }

  function correct({ current, recordDetails }: SubmitInput): WorkspaceChange {
    const old = workspace.now().correction?.record;
    const scene = documentOf(current);
    return {
      key: JSON.stringify(['correct', old?.id, old?.version, scene, recordDetails]),
      send: async ([requestId]) => {
        if (!old) return;
        const recorded = await saveRecord(garden.id, old, { scene, details: recordDetails }, requestId);
        workspace.send({ type: 'correctionCleared' });
        showResult({ kind: 'recorded', date: recorded.date, record: recorded });
        // The work on screen takes the new version at once, so it stays the latest record meanwhile.
        const listed = workspace.recordsNow().find((item) => item.id === old.id);
        workspace.recordSaved({ ...recorded, deleted: false, bedName: listed?.bedName });
      },
    };
  }

  function revise({ action, details }: SubmitInput): WorkspaceChange {
    const { activity } = action;
    return {
      key: JSON.stringify([action.kind, activity?.id, activity?.version, details]),
      send: async ([requestId]) => {
        if (!activity) return;
        const save = action.kind === 'cancel' ? cancelActivity : reviseActivity;
        const value = await save(activity, details, requestId);
        activityChanged(value);
        showResult({ kind: 'planned', date: value.plannedDate, activity: value }, action.surface);
      },
    };
  }

  function submitDelete({ action, current }: SubmitInput): WorkspaceChange {
    const { record } = action;
    return {
      key: JSON.stringify(['delete record', record?.id, record?.version]),
      send: async ([requestId]) => {
        if (!record) return;
        await deleteRecord(current.id, record.id, record.version, requestId);
        if (action.surface === 'fullCalendar') workspace.fullCalendarSelectionClosed();
        // A refresh may have landed during the delete: start from the records stored now, not those of the submit.
        workspace.recordRemoved(record.id);
        if (action.surface !== 'fullCalendar') showDate(action.date, workspace.recordsNow());
      },
    };
  }

  function undo({ action }: Pick<SubmitInput, 'action'>): WorkspaceChange {
    const { activity } = action;
    return {
      key: JSON.stringify(['undo', activity?.id, activity?.version]),
      // The photos of the work go with it.
      marks: activity && [workPhotosKey(activity.gardenId)],
      send: async ([requestId]) => {
        if (!activity) return;
        await undoActivity(activity, requestId);
        if (action.surface === 'fullCalendar') workspace.fullCalendarSelectionClosed();
        // The day shows without it at once; the refresh after the dialog reads the later records again.
        workspace.activityRemoved(activity.id);
        if (activity.completionRecordId) workspace.recordRemoved(activity.completionRecordId);
        if (action.surface !== 'fullCalendar') showDate(action.date, workspace.recordsNow());
      },
    };
  }

  // A deletion sends no request id: the activity's version says which it deletes.
  function submitDeleteActivity({ action }: Pick<SubmitInput, 'action'>): WorkspaceChange {
    const { activity } = action;
    return {
      send: async () => {
        if (!activity) return;
        await deleteActivity(activity);
        if (action.surface === 'fullCalendar') workspace.fullCalendarSelectionClosed();
        workspace.activityRemoved(activity.id);
        if (action.surface !== 'fullCalendar') showDate(action.date, workspace.recordsNow());
      },
    };
  }

  return {
    add,
    complete,
    correct,
    revise,
    deleteRecord: submitDelete,
    undo,
    deleteActivity: submitDeleteActivity,
  };
}
