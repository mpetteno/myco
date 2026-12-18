/*
 * The values the screens of the workspace read, built from its parts: the model's raw events
 * become commands named for what they do. See types/workspaceScreens.ts; the drafts screens'
 * values are built in utils/draftScreens.ts.
 */

import type { WorkspaceParts } from '@/features/garden-workspace/hooks/useWorkspaceController';
import type {
  ActionFormScreen,
  FullCalendarScreen,
  InspectionCommands,
  PageScreen,
  InspectionData,
  PhoneRecapScreen,
  ScreenShown,
  ScreenValues,
} from '@/features/garden-workspace/types/workspaceScreens';
import {
  correctionEditorScreen,
  draftActionsScreen,
  draftEditorScreen,
  draftsScreen,
} from '@/features/garden-workspace/utils/draftScreens';
import { readEntry } from '@/features/garden-workspace/utils/workspaceReads';
import { dayKey } from '@/shared/units/days';

/** What shows, with the two facts around it that every screen reads. */
export function screenShown(parts: WorkspaceParts): ScreenShown {
  return { ...parts.shown, phone: parts.phone, active: parts.props.active !== false };
}

/** What the workspace page draws itself, around its screens. */
export function pageScreen(parts: WorkspaceParts, shown: ScreenShown): PageScreen {
  const { send, discard } = parts;
  return {
    model: parts.model,
    shown,
    data: {
      garden: parts.metadata,
      draft: parts.draft,
      correction: parts.correction,
      notes: parts.notes,
      targets: parts.targets,
      locationsUnavailable: parts.locationsUnavailable,
      phoneVisited: parts.phoneVisited,
      fullOpen: parts.fullOpen,
      fullVisit: parts.fullVisit,
      feedbackMessage: parts.feedbackMessage,
      refreshing: parts.refreshing,
    },
    commands: {
      retry: () => {
        parts.clearError();
        void parts.refresh(parts.viewingCurrentLayout ? 'todaysGarden' : 'readDayAgain');
      },
      cancelPlanPrompt: () => send({ type: 'requestedPlanCancelled' }),
      discard: () => {
        const next = discard?.run;
        send({ type: 'discardAnswered' });
        next?.();
      },
      stay: () => send({ type: 'discardAnswered' }),
      closeNotes: parts.closeNotes,
      noteChanged: parts.noteChanged,
      chooseGardens: parts.chooseGardens,
      retryLocations: parts.refreshPhone,
    },
  };
}

/** The values of the screens of the workspace. */
export function screenValues(parts: WorkspaceParts, shown: ScreenShown): ScreenValues {
  const { metadata, busy, action, seedbedEvents, handleSelection } = parts;
  return {
    inspection: { model: parts.model, shown, data: inspectionData(parts), commands: inspectionCommands(parts) },
    phoneRecap: phoneRecap(parts, shown),
    fullSelection: {
      data: { gardenId: metadata.id, busy, recordPending: busy || !!action, seedbedEvents },
      commands: { act: (kind, selection, garden) => handleSelection(kind, selection, 'full', garden) },
    },
    drafts: draftsScreen(parts, shown),
    draftEditor: draftEditorScreen(parts, shown),
    correctionEditor: correctionEditorScreen(parts, shown),
    draftActions: draftActionsScreen(parts),
    fullCalendar: fullCalendar(parts, shown),
    standalonePlanner: {
      shown,
      data: { busy },
      commands: {
        close: () => parts.request(() => parts.send({ type: 'dialogClosed' })),
        openCalendar: parts.openCalendarFromMenu,
      },
      heading: parts.plannerHeading,
    },
    actionForm: actionForm(parts, shown),
  };
}

function inspectionData(parts: WorkspaceParts): InspectionData {
  const { workLoaded, workError, seedbedError } = parts;
  return {
    garden: parts.metadata,
    entries: parts.entries,
    events: parts.events,
    seedbedEvents: parts.seedbedEvents,
    seedbedError,
    currentEvent: parts.currentEvent,
    currentInspection: parts.currentInspection,
    workLoaded,
    workError,
    busy: parts.busy,
    reading: parts.dayRead.reading,
    refreshing: parts.refreshing,
    statistics: { value: parts.inspectedStatistics, loaded: workLoaded, incomplete: seedbedError || workError },
  };
}

function inspectionCommands(parts: WorkspaceParts): InspectionCommands {
  const { send, inspectionBed, handleSelection, returnToCalendarDay, refresh } = parts;
  return {
    settings: parts.settings,
    focusBed: (bed) => send({ type: 'bedFocused', bed }),
    openDrafts: () => parts.openDrafts(),
    act: (kind, selection) => {
      if (kind === 'revise') send({ type: 'inspectionCalendarOpened' });
      handleSelection(kind, selection, 'inspection');
    },
    toggleCalendar: parts.toggleInspectionCalendar,
    closeCalendar: parts.closeInspectionCalendar,
    openFullCalendar: parts.openFullCalendar,
    showDate: (date) => parts.showDate(date),
    showToday: () => returnToCalendarDay(dayKey()),
    returnToCalendarDay,
    showCalendarRecord: parts.showCalendarRecord,
    openEntry: (entry) =>
      parts.openActivity(
        () => readEntry(entry),
        entry.task?.activityType,
        !entry.bedId || entry.bedId === inspectionBed?.id ? inspectionBed : undefined,
        { fromCalendar: true },
      ),
    refreshDay: () => void refresh(),
    refreshWork: () => void refresh('keepDay'),
    refreshToday: () => refresh('todaysGarden'),
    saveSeedbedAdjustment: parts.saveSeedbedAdjustment,
    savePlantOutcome: parts.savePlantOutcome,
    saveComposters: parts.saveComposters,
    openNotes: parts.openNotes,
    closeDirectComposter: () => send({ type: 'phoneInspectionClosed' }),
  };
}

function phoneRecap(parts: WorkspaceParts, shown: ScreenShown): PhoneRecapScreen {
  const { actualRecord, currentRecap, currentEvent, workLoaded, workError, actualReadError } = parts;
  return {
    shown,
    data: {
      place: {
        garden: parts.actualGarden,
        name: parts.metadata.name,
        recordedDate: currentRecap || workError ? actualRecord?.date : undefined,
        settings: parts.settings,
        targets: parts.targets,
        locationsUnavailable: parts.locationsUnavailable,
      },
      status: {
        recapLoading: !workLoaded || (!!currentEvent && !currentRecap && !actualReadError && !workError),
        recapError: actualReadError,
        workLoaded,
        workError,
        refreshing: parts.refreshing,
        recordPending: parts.action?.surface === 'phone',
        today: parts.today,
      },
      work: {
        entries: parts.entries,
        seedbedEvents: parts.seedbedEvents,
        externalNoteRevision: parts.externalNoteRevision,
      },
      statistics: { value: parts.statistics, loaded: workLoaded, incomplete: parts.seedbedError || workError },
    },
    commands: {
      onChooseGarden: parts.chooseGardens,
      onDrafts: () => parts.openDrafts(),
      onEditBed: parts.editPhoneBed,
      onCalendar: parts.openCalendarFromMenu,
      onRefresh: parts.refreshPhone,
      onMap: parts.openPhoneMap,
      onComposter: parts.openPhoneComposter,
      onRecord: (value) => parts.handleSelection('done', value, 'phone'),
    },
  };
}

function fullCalendar(parts: WorkspaceParts, shown: ScreenShown): FullCalendarScreen {
  const { send, fullSelection } = parts;
  return {
    shown,
    data: {
      open: parts.fullOpen,
      garden: parts.actualGarden,
      gardenName: parts.metadata.name,
      backLabel: parts.props.fullCalendar.backLabel,
      revision: parts.fullRevision,
      initialDay: parts.inspection.date,
      selection: fullSelection,
    },
    commands: {
      close: parts.closeFullCalendar,
      openEntry: parts.openFullEntry,
      plan: parts.planFromFull,
      back: () => {
        if (shown.inline === 'full') parts.request(() => send({ type: 'dialogClosed' }));
        else parts.fullSelectionClosed();
      },
    },
  };
}

function actionForm(parts: WorkspaceParts, shown: ScreenShown): ActionFormScreen {
  const { action, send } = parts;
  // Work changed from the full calendar is read again there.
  const fromFull = action?.surface === 'full';
  return {
    model: parts.model,
    shown,
    data: { draft: parts.draft, seedbedEvents: parts.seedbedEvents },
    commands: {
      close: () => send({ type: 'dialogClosed' }),
      draftChanged: (value) => parts.adoptDraft(value, action?.bedId ?? parts.bedToOpen?.id),
      unplanned: (id) => {
        parts.taskRemoved(id);
        if (fromFull) parts.fullWorkChanged();
      },
      planSaved: (scheduled, close) => {
        parts.tasksSaved(scheduled);
        if (fromFull) parts.fullWorkChanged();
        if (close) send({ type: 'dialogClosed' });
        // Work recorded from the plan changes what Actual state shows, so its view is read again.
        void parts.refresh(scheduled.some((task) => task.status === 'completed') ? 'readDayAgain' : 'keepDay');
      },
      submit: parts.submit,
    },
  };
}
