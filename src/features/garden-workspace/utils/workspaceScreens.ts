/*
 * The values the Actual state and phone screens read, built from the parts of the workspace:
 * the model's raw events become commands named for what they do. See types/workspaceScreens.ts.
 */

import type { WorkspaceParts } from '@/features/garden-workspace/hooks/useWorkspaceController';
import type {
  InspectionCommands,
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

/** The values of the Actual state and phone screens. */
export function screenValues(parts: WorkspaceParts): ScreenValues {
  const shown: ScreenShown = { ...parts.shown, phone: parts.phone, active: parts.props.active !== false };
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
