/*
 * The values the screens of the workspace read, built from its parts: the model's raw events
 * become commands named for what they do. See types/workspaceScreens.ts; the drafts screens'
 * values are built in utils/draftScreens.ts, and the page the headers read is described in
 * types/workspaceHeader.ts.
 */

import type { WorkspaceParts } from '@/features/garden-workspace/hooks/useWorkspaceController';
import type { HeaderPage } from '@/features/garden-workspace/types/workspaceHeader';
import type {
  ActionFormScreen,
  FullCalendarScreen,
  WorkspaceActualStateCommands,
  PageScreen,
  WorkspaceActualStateData,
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
import type { NotesGarden } from '@/features/notes/types/gardenNotes';
import { localDay } from '@/shared/units/days';

/** What shows, with the two facts around it that every screen reads. */
export function screenShown(parts: WorkspaceParts): ScreenShown {
  return { ...parts.shown, phoneLayout: parts.phoneLayout, active: parts.props.active !== false };
}

/** What the workspace page draws itself, around its screens. */
export function pageScreen(parts: WorkspaceParts, shown: ScreenShown): PageScreen {
  const { send, discard } = parts;
  return {
    model: parts.model,
    shown,
    data: {
      garden: parts.garden,
      draft: parts.draft,
      correction: parts.correction,
      notes: parts.notes,
      notesGarden: notesGarden(parts, shown),
      phoneVisited: parts.phoneVisited,
      fullCalendarOpen: parts.fullCalendarOpen,
      fullCalendarVisited: parts.fullCalendarVisited,
      entries: parts.entries,
      work: { loaded: parts.workLoaded, failed: parts.workError },
    },
    commands: {
      discard: () => {
        const next = discard?.run;
        send({ type: 'discardAnswered' });
        next?.();
      },
      stay: () => send({ type: 'discardAnswered' }),
      closeNotes: parts.closeNotes,
      chooseGardens: parts.chooseGardens,
      openCalendar: parts.openCalendarFromMenu,
      openWorkEntry: parts.openEntryFromMenu,
    },
  };
}

/** The page the headers read: where the workspace stands, the ways out of it and its notices. */
export function headerPage(parts: WorkspaceParts, shown: ScreenShown): HeaderPage {
  const { send, whenLeaveAllowed } = parts;
  return {
    data: {
      phoneLayout: shown.phoneLayout,
      today: parts.today,
      page: parts.page,
      gardenView: parts.gardenView,
      gardenName: parts.garden.name,
      shownState: parts.shownState,
      phoneFocus: parts.phoneFocus,
      phoneBedEdit: parts.phoneBedEdit,
      draft: parts.draft,
      correction: parts.correction,
      acting: !!parts.action,
      draftListOpen: parts.draftListOpen,
      draftListShown: shown.draftListShown,
      busy: parts.busy,
      reading: parts.dayRead.reading,
      workLoaded: parts.workLoaded,
      workError: parts.workError,
    },
    commands: {
      whenLeaveAllowed,
      chooseGardens: parts.chooseGardens,
      changePage: parts.changePage,
      changeGardenView: parts.changeGardenView,
      backFromPhoneDraft: parts.backFromPhoneDraft,
      beginPlan: (bedId) => parts.openDraftDialog('plan', { bedId }),
      openDraftList: (bedId) => send({ type: 'draftListOpened', bedId }),
      openDraftActions: () => send({ type: 'draftActionsOpened' }),
      closePhoneFocus: () => whenLeaveAllowed(() => send({ type: 'phoneFocusClosed' })),
      openNotes: parts.openNotes,
    },
    notices: {
      error: parts.bannerError,
      refreshing: parts.refreshing,
      retry: () => {
        parts.clearError();
        void parts.refresh(parts.viewingCurrentLayout ? 'todaysGarden' : 'readDayAgain');
      },
      planRequested: !!parts.requestedPlan,
      cancelPlanPrompt: () => send({ type: 'requestedPlanCancelled' }),
    },
  };
}

/** The values of the screens of the workspace. */
export function screenValues(parts: WorkspaceParts, shown: ScreenShown): ScreenValues {
  const { garden, busy, action, seedbedEvents, handleSelection } = parts;
  return {
    actualState: { model: parts.model, shown, data: actualStateData(parts), commands: actualStateCommands(parts) },
    phoneRecap: phoneRecap(parts, shown),
    fullCalendarSelection: {
      data: { gardenId: garden.id, busy, recordPending: busy || !!action, seedbedEvents },
      commands: { act: (kind, selection, garden) => handleSelection(kind, selection, 'fullCalendar', garden) },
    },
    drafts: draftsScreen(parts, shown),
    draftEditor: draftEditorScreen(parts, shown),
    correctionEditor: correctionEditorScreen(parts, shown),
    draftActions: draftActionsScreen(parts),
    fullCalendar: fullCalendar(parts, shown),
    draftPlanVisible: {
      shown,
      data: { busy },
      commands: {
        close: () => parts.whenLeaveAllowed(() => parts.send({ type: 'dialogClosed' })),
      },
      heading: parts.draftPlanHeading,
    },
    actionForm: actionForm(parts, shown),
  };
}

// The garden the notes are kept in, the same on every screen: on a phone, places that could not be
// read are offered to be read again.
function notesGarden(parts: WorkspaceParts, shown: ScreenShown): NotesGarden {
  return {
    id: parts.garden.id,
    name: parts.garden.name,
    targets: parts.targets,
    locationsUnavailable: shown.phoneLayout && parts.locationsUnavailable,
    onRetryLocations: parts.refreshPhone,
  };
}

function actualStateData(parts: WorkspaceParts): WorkspaceActualStateData {
  const { workLoaded, workError, seedbedError } = parts;
  return {
    garden: parts.garden,
    entries: parts.entries,
    records: parts.records,
    seedbedEvents: parts.seedbedEvents,
    seedbedError,
    currentRecord: parts.currentRecord,
    latestRecordShown: parts.latestRecordShown,
    workLoaded,
    workError,
    busy: parts.busy,
    reading: parts.dayRead.reading,
    refreshing: parts.refreshing,
    statistics: { value: parts.shownStatistics, loaded: workLoaded, incomplete: seedbedError || workError },
  };
}

function actualStateCommands(parts: WorkspaceParts): WorkspaceActualStateCommands {
  const { send, focusedBed, handleSelection, returnToCalendarDay, refresh } = parts;
  return {
    settings: parts.settings,
    focusBed: (bed) => send({ type: 'bedFocused', bed }),
    openDrafts: () => parts.changePage('drafts'),
    act: (kind, selection) => {
      if (kind === 'revise') send({ type: 'actualStateCalendarOpened' });
      handleSelection(kind, selection, 'actualState');
    },
    toggleCalendar: parts.toggleActualStateCalendar,
    closeCalendar: parts.closeActualStateCalendar,
    openFullCalendar: parts.openFullCalendar,
    showDate: (date) => parts.showDate(date),
    showToday: () => returnToCalendarDay(localDay()),
    returnToCalendarDay,
    showCalendarRecord: parts.showCalendarRecord,
    openEntry: (entry) =>
      parts.openActivity(
        () => readEntry(entry),
        entry.activity?.activityType,
        !entry.bedId || entry.bedId === focusedBed?.id ? focusedBed : undefined,
        { fromCalendar: true },
      ),
    refreshDay: () => void refresh(),
    refreshWork: () => void refresh('keepDay'),
    refreshToday: () => refresh('todaysGarden'),
    saveSeedbedAdjustment: parts.saveSeedbedAdjustment,
    savePlantOutcome: parts.savePlantOutcome,
    saveBedName: parts.saveBedName,
    openNotes: parts.openNotes,
    closeDirectComposter: () => send({ type: 'phoneFocusClosed' }),
  };
}

function phoneRecap(parts: WorkspaceParts, shown: ScreenShown): PhoneRecapScreen {
  const { actualRecord, currentRecap, currentRecord, workLoaded, workError, actualReadError } = parts;
  return {
    shown,
    data: {
      place: {
        garden: parts.actualGarden,
        name: parts.garden.name,
        recordedDate: currentRecap || workError ? actualRecord?.date : undefined,
        settings: parts.settings,
        notes: notesGarden(parts, shown),
      },
      status: {
        recapLoading: !workLoaded || (!!currentRecord && !currentRecap && !actualReadError && !workError),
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
      },
      statistics: { value: parts.statistics, loaded: workLoaded, incomplete: parts.seedbedError || workError },
    },
    commands: {
      onChooseGarden: parts.chooseGardens,
      onDrafts: () => parts.changePage('drafts'),
      onEditBed: parts.editPhoneBed,
      onRenameBed:
        actualRecord && currentRecap && workLoaded && !workError
          ? (rename) => parts.saveBedName(actualRecord, rename)
          : undefined,
      onRefresh: parts.refreshPhone,
      onMap: parts.openPhoneMap,
      onComposter: parts.openPhoneComposter,
      onRecord: (value) => parts.handleSelection('done', value, 'phone'),
    },
  };
}

function fullCalendar(parts: WorkspaceParts, shown: ScreenShown): FullCalendarScreen {
  const { send, fullCalendarSelection } = parts;
  return {
    shown,
    data: {
      open: parts.fullCalendarOpen,
      garden: parts.actualGarden,
      gardenName: parts.garden.name,
      backLabel: parts.props.fullCalendar.backLabel,
      initialDay: parts.shownState.date,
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
      back: () => {
        if (shown.inlineDialogSurface === 'fullCalendar') parts.whenLeaveAllowed(() => send({ type: 'dialogClosed' }));
        else parts.fullCalendarSelectionClosed();
      },
    },
  };
}

function actionForm(parts: WorkspaceParts, shown: ScreenShown): ActionFormScreen {
  const { action, send } = parts;
  // A change saved from the full calendar may be another garden's: the calendar reads it again.
  const fromFull = action?.surface === 'fullCalendar';
  return {
    model: parts.model,
    shown,
    data: { draft: parts.draft, seedbedEvents: parts.seedbedEvents },
    commands: {
      close: () => send({ type: 'dialogClosed' }),
      draftChanged: (value) => parts.adoptDraft(value, action?.bedId ?? parts.bedToOpen?.id),
      unplanned: (id) => {
        parts.activityRemoved(id);
        if (fromFull) parts.otherWorkChanged();
      },
      planSaved: (scheduled, close) => {
        parts.activitiesSaved(scheduled);
        if (fromFull) parts.otherWorkChanged();
        if (close) send({ type: 'dialogClosed' });
        // Work recorded from the plan changes what Actual state shows, so its view is read again.
        void parts.refresh(scheduled.some((activity) => activity.status === 'completed') ? 'readDayAgain' : 'keepDay');
      },
      submit: parts.submit,
    },
  };
}
