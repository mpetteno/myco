/*
 * What the dialogs on the calendar and the records save: a planned activity done, a corrected
 * record, a revised or cancelled activity, and a deleted record. Each is a change of the workspace
 * whose key names what it sends, and shows its result where the dialog was opened.
 */

import { isWorkOnlyCompletion } from '@/domain/activities/activities';
import { documentOf } from '@/domain/gardens/gardenDocument';
import { correctedWords } from '@/domain/records/composterChange';
import { isSeedbedOnlyActivity } from '@/domain/seedbed/recordedSeedbed';
import type { WorkspaceChange, WorkspaceState } from '@/features/garden-workspace/types/workspaceTypes';
import { cancelActivity, completeActivity, reviseActivity } from '@/features/records/api/activityRepository';
import { deleteRecord, saveRecord } from '@/features/records/api/recordCorrectionRepository';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { sameData } from '@/shared/types/sameData';

import type { ActualStateMoves } from './useActualStateMoves';
import type { DialogChange, SubmitInput } from './useDraftSubmits';

// The parts of the workspace this hook reads.
type Parts = Pick<
  WorkspaceState,
  | 'clearCorrection'
  | 'correctionRef'
  | 'recordRemoved'
  | 'recordSaved'
  | 'recordsNow'
  | 'fullCalendarSelectionClosed'
  | 'garden'
  | 'activityChanged'
>;

export type RecordSubmits = {
  complete: DialogChange;
  correct: DialogChange;
  revise: DialogChange;
  deleteRecord: DialogChange;
};

/** Saves the dialogs on activities and records. */
export function useRecordSubmits(workspace: Parts, { showResult, showDate }: ActualStateMoves): RecordSubmits {
  const { garden, activityChanged } = workspace;
  const { t, locale } = useI18n();

  function complete({ action, recordDetails, actual }: SubmitInput): WorkspaceChange {
    const { activity } = action;
    return {
      key: JSON.stringify(['complete', activity?.id, activity?.version, recordDetails, actual ?? null]),
      send: async ([requestId]) => {
        if (!activity) return;
        const { activity: completed, record: saved } = await completeActivity(activity, recordDetails, requestId, {
          actual,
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
    const old = workspace.correctionRef.current?.record;
    const scene = documentOf(current);
    const composters = scene.composters ?? [];
    const shown = old && correctedWords(old, composters, { t, locale });
    const unchanged = shown?.title === recordDetails.title && shown.notes === recordDetails.notes;
    // Words left as the app wrote them go back as they are saved, so each reader still gets their own,
    // unless the correction changed the composter they tell of.
    const kept = old && unchanged && sameData(old.scene.composters ?? [], composters);
    const details = kept ? { ...recordDetails, title: old.title, notes: old.notes } : recordDetails;
    return {
      key: JSON.stringify(['correct', old?.id, old?.version, scene, details]),
      send: async ([requestId]) => {
        if (!old) return;
        const recorded = await saveRecord(garden.id, old, { scene, details, wordsByApp: unchanged }, requestId);
        workspace.clearCorrection();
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

  return { complete, correct, revise, deleteRecord: submitDelete };
}
