/*
 * The values the screens of the recorded garden read, built from the parts of the workspace:
 * Actual state and the recap a phone opens on. See types/workspaceScreens.ts.
 */

import type { CalendarEntry } from '@/domain/calendar/calendarEntries';
import type { WorkspaceParts } from '@/features/garden-workspace/hooks/useWorkspaceController';
import type {
  PhoneRecapScreen,
  ScreenShown,
  WorkspaceActualStateCommands,
  WorkspaceActualStateData,
  WorkspaceActualStateParts,
} from '@/features/garden-workspace/types/workspaceScreens';
import { notesGarden } from '@/features/garden-workspace/utils/screenGardens';
import { readEntry } from '@/features/garden-workspace/utils/workspaceReads';
import { localDay } from '@/shared/units/days';

/** Actual state: the garden as recorded on the day shown, and what is done from it. */
export function actualStateScreen(parts: WorkspaceParts, shown: ScreenShown): WorkspaceActualStateParts {
  return { model: parts.model, shown, data: actualStateData(parts), commands: actualStateCommands(parts) };
}

/** The recap a phone opens on. */
export function phoneRecapScreen(parts: WorkspaceParts, shown: ScreenShown): PhoneRecapScreen {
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
        care: parts.care,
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
      onUndo: (value) => parts.handleSelection('undo', value, 'phone'),
      onDelete: (value) => parts.handleSelection('deleteActivity', value, 'phone'),
      onAdd: canAddWork(parts)
        ? (onAdded, bedId) => parts.addActivity({ date: parts.today, bedId, surface: 'phone', onAdded })
        : undefined,
    },
  };
}

/** Whether work can be added without a draft: it is on a bed of the garden as last recorded, so that is read first. */
export function canAddWork({ workLoaded, workError, currentRecord, actualRecord }: WorkspaceParts): boolean {
  return workLoaded && !workError && (!currentRecord || !!actualRecord);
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
    care: parts.care,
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
  const openEntry = (entry: CalendarEntry) =>
    parts.openActivity(
      () => readEntry(entry),
      entry.activity?.activityType,
      !entry.bedId || entry.bedId === focusedBed?.id ? focusedBed : undefined,
      { fromCalendar: true },
    );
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
    showDate: returnToCalendarDay,
    showToday: () => returnToCalendarDay(localDay()),
    returnToCalendarDay,
    addActivity: canAddWork(parts)
      ? (day, bedId = focusedBed?.id) =>
          parts.addActivity({ date: day, bedId, surface: 'actualState', onAdded: openEntry })
      : undefined,
    openEntry,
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
