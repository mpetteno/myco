/*
 * The values the screens of the garden's work read, built from the parts of the workspace: the
 * full calendar, and the dialog of a change with the plan of a draft it may hold. See
 * types/workspaceScreens.ts.
 */

import type { WorkspaceParts } from '@/features/garden-workspace/hooks/useWorkspaceController';
import type {
  ActionFormScreen,
  FullCalendarScreen,
  ScreenShown,
} from '@/features/garden-workspace/types/workspaceScreens';
import { canAddWork } from '@/features/garden-workspace/utils/recordedScreens';

/** The full calendar, over the garden's pages. */
export function fullCalendarScreen(parts: WorkspaceParts, shown: ScreenShown): FullCalendarScreen {
  const { send, fullCalendarSelection } = parts;
  return {
    shown,
    data: {
      open: parts.fullCalendarOpen,
      garden: parts.actualGarden,
      gardenName: parts.garden.name,
      backLabel: parts.props.fullCalendar.backLabel,
      initialDay: parts.shownState.date,
      care: parts.care,
      selection: fullCalendarSelection,
    },
    commands: {
      close: parts.closeFullCalendar,
      openEntry: parts.openFullCalendarEntry,
      recordEntry: async (entry) => {
        const planned = await parts.readWorkToRecord(entry);
        if (planned) parts.handleSelection('done', planned.value, 'fullCalendar', planned.garden);
      },
      plan: parts.planFromFullCalendar,
      addActivity: canAddWork(parts)
        ? (day) => parts.addActivity({ date: day, surface: 'fullCalendar', onAdded: parts.openFullCalendarAt })
        : undefined,
      back: () => {
        if (shown.inlineDialogSurface === 'fullCalendar') parts.whenLeaveAllowed(() => send({ type: 'dialogClosed' }));
        else parts.fullCalendarSelectionClosed();
      },
    },
  };
}

/** The dialog of a change, and what the plan of a draft tells the page from inside it. */
export function actionFormScreen(parts: WorkspaceParts, shown: ScreenShown): ActionFormScreen {
  const { action, draft, send, seedbedEvents, busy, entries } = parts;
  // A change saved from the full calendar may be another garden's: the calendar reads it again.
  const fromFull = action?.surface === 'fullCalendar';
  return {
    model: parts.model,
    shown,
    data: {
      draft,
      draftClosable: !!draft && parts.closableDraftIds.has(draft.id),
      draftPlannedCount: draftPlannedCount(parts),
      seedbedEvents,
      busy,
      entries,
    },
    commands: {
      close: () => send({ type: 'dialogClosed' }),
      draftChanged: (value) => parts.adoptDraft(value, action?.bedId ?? parts.bedToOpen?.id),
      unplanned: (id) => {
        parts.activityRemoved(id);
        if (fromFull) parts.otherWorkChanged();
      },
      planSaved: (scheduled, { close }) => {
        parts.activitiesSaved(scheduled);
        if (fromFull) parts.otherWorkChanged();
        if (close) send({ type: 'dialogClosed' });
        // Work recorded from the plan changes what Actual state shows, so its view is read again.
        void parts.refresh(scheduled.some((activity) => activity.status === 'completed') ? 'readDayAgain' : 'keepDay');
      },
      closeDraft: () => draft && parts.changeDraftClosed(draft, true),
      submit: parts.submit,
      undo: parts.undo,
      deleteActivity: parts.deleteActivity,
      undone: () => {
        if (fromFull) parts.otherWorkChanged();
        void parts.refresh('readDayAgain');
      },
    },
  };
}

function draftPlannedCount({ draft, activities, workLoaded, workError }: WorkspaceParts): number | undefined {
  if (!draft || !workLoaded || workError) return undefined;
  return activities.filter(({ status, sourceDraftId }) => status === 'planned' && sourceDraftId === draft.id).length;
}
