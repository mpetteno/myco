/*
 * What the dialogs of the workspace and the calendar of all gardens are given, in their own
 * shapes, from the open action and the workspace's values (types/workspaceScreens.ts).
 */

import type { ReactNode } from 'react';

import type { Activity } from '@/domain/activities/activities';
import type { DraftSource, GardenDraft } from '@/domain/activities/drafts';
import type { DialogStart } from '@/features/actual-state/hooks/useChangeDetails';
import type { CalendarHost } from '@/features/calendar/types/workCalendar';
import type { WorkspaceAction } from '@/features/garden-workspace/types/workspaceModel';
import type { FullCalendarCommands, FullCalendarData } from '@/features/garden-workspace/types/workspaceScreens';

/** The open draft as the planner's source: the garden the plan was opened on, at its version. */
export function planSource(draft: GardenDraft, action: WorkspaceAction): DraftSource {
  return { draftId: draft.id, version: action.garden.version, title: draft.title, garden: action.garden };
}

/** What the fields of the dialog of an action start with. */
export function dialogStart(action: WorkspaceAction): DialogStart {
  const { title, areaNumbers, date, notes, bedId } = action;
  return { title, areaNumbers, date, notes, bedId };
}

/** What the fields start with when planned work is recorded as done on `date`. */
export function recordStart(activity: Activity, date: string): DialogStart {
  return { date, title: activity.title, areaNumbers: activity.areaNumbers, notes: activity.notes };
}

/** What the calendar of all gardens is opened with; `overlay` is drawn over it. */
export function fullCalendarHost(
  data: FullCalendarData,
  commands: FullCalendarCommands,
  overlay: ReactNode,
): CalendarHost & { overlay?: ReactNode } {
  return {
    open: data.open,
    initialDay: data.initialDay,
    onEntry: commands.openEntry,
    onRecord: commands.recordEntry,
    onPlan: commands.plan,
    onAdd: commands.addActivity,
    overlay,
  };
}
