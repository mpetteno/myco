/*
 * What Actual state and the calendar beside it are given, in their own shapes
 * (actual-state/types), from the workspace's values for that screen. What is drawn (the
 * header, the calendar panel, the statistics) is handed in by the component that draws it.
 */

import type { ReactNode } from 'react';

import type {
  ActualStateComposters,
  ActualStateProps,
  ActualStateRecords,
  ActualStateScreen,
} from '@/features/actual-state/types/actualStatePage';
import type {
  CalendarNavigation,
  CalendarPanel,
  CalendarPanelSource,
  CalendarPanelState,
} from '@/features/actual-state/types/gardenCalendar';
import type { WorkspaceActualStateParts } from '@/features/garden-workspace/types/workspaceScreens';
import type { EditorHeaderRenderer } from '@/features/layout-editor/garden/types/editorHeader';
import type { Translator } from '@/shared/i18n/i18n';

// What the component draws for the page, and the language its labels are in.
type PageSlots = {
  readonly renderHeader: EditorHeaderRenderer;
  /** The calendar panel when it is open. */
  readonly calendarPanel: ReactNode;
  readonly renderPlantStatistics: ActualStateRecords['renderPlantStatistics'];
  readonly t: Translator;
};

/** The calendar panel's four groups. */
export type CalendarPanelProps = {
  readonly source: CalendarPanelSource;
  readonly status: CalendarPanelState;
  readonly navigation: CalendarNavigation;
  readonly panel: CalendarPanel;
};

/** The props of the Actual state page. */
export function actualStatePage(parts: WorkspaceActualStateParts, slots: PageSlots): ActualStateProps {
  const { model, shown, data, commands } = parts;
  return {
    shownState: model.shownState,
    screen: pageScreen(parts, slots.renderHeader),
    navigation: {
      bedFocus: model.focusedBed,
      onBedFocus: commands.focusBed,
      onDrafts: commands.openDrafts,
      settings: commands.settings,
      onAction: commands.act,
    },
    calendar: {
      panel: slots.calendarPanel,
      reviewing: shown.inlineDialogSurface === 'actualState',
      onToggle: commands.toggleCalendar,
      onClose: commands.closeCalendar,
    },
    seedbed: {
      events: data.seedbedEvents,
      loadFailed: data.seedbedError,
      onRefresh: commands.refreshWork,
      onSaveAdjustment: commands.saveSeedbedAdjustment,
    },
    records: pageRecords(parts, slots.renderPlantStatistics),
    composters: pageComposters(parts, slots.t),
    onNotes: pageNotes(parts, slots.t),
  };
}

/** The four groups of the calendar beside Actual state: a day opens on the garden, an activity on its bed. */
export function actualStateCalendar({ model, shown, data, commands }: WorkspaceActualStateParts): CalendarPanelProps {
  const { activityReturn } = model;
  const { workLoaded, workError } = data;
  return {
    source: {
      shownState: model.shownState,
      bedId: model.focusedBed?.id,
      entries: data.entries,
      records: data.records,
      garden: data.garden,
    },
    status: {
      visible: shown.actualStateVisible && shown.active && workLoaded && !workError,
      busy: data.busy || data.reading,
      reading: !workLoaded || data.reading,
      refreshing: data.refreshing,
      historyReady: workLoaded && !workError,
    },
    navigation: {
      onDay: commands.showDate,
      onToday: commands.showToday,
      onRecord: commands.showCalendarRecord,
      onBackToDay: activityReturn && (() => commands.returnToCalendarDay(activityReturn.date)),
      onEntry: commands.openEntry,
    },
    panel: {
      onRefresh: commands.refreshDay,
      onClose: commands.closeCalendar,
      onFullCalendar: commands.openFullCalendar,
    },
  };
}

// The screen the page sits in. On a phone it is a screen of its own only while a bed or a composter is in focus.
function pageScreen(
  { model, shown, data }: WorkspaceActualStateParts,
  renderHeader: EditorHeaderRenderer,
): ActualStateScreen {
  return {
    renderHeader,
    view: model.gardenView,
    busy: data.busy || data.reading,
    loading: !data.workLoaded || data.reading,
    phoneLayout: shown.phoneLayout && !!model.phoneFocus,
    visible: shown.actualStateVisible,
    garden: data.garden,
  };
}

// Plant records: outcomes are saved on the latest record, once the work has been read.
function pageRecords(
  { data, commands }: WorkspaceActualStateParts,
  renderPlantStatistics: ActualStateRecords['renderPlantStatistics'],
): ActualStateRecords {
  const { workLoaded, workError, latestRecordShown } = data;
  return {
    currentLayout: data.currentRecord ?? undefined,
    onPlantOutcome:
      workLoaded && !workError && latestRecordShown
        ? (bedId, details) => commands.savePlantOutcome(latestRecordShown, bedId, details)
        : undefined,
    renderPlantStatistics,
    onReloadPlants: () => void commands.refreshToday(),
  };
}

// Composters: saved once the work has been read; a phone opens one straight from the recap.
function pageComposters(
  { model, shown, data, commands }: WorkspaceActualStateParts,
  t: Translator,
): ActualStateComposters {
  return {
    onSave: data.workLoaded && !data.workError ? commands.saveComposters : undefined,
    onRefresh: commands.refreshToday,
    onNotes: (target, mode, origin) =>
      commands.openNotes({ target, startInForm: mode === 'create', backLabel: t('phone.backToComposter') }, origin),
    directId: shown.phoneLayout ? model.phoneFocus?.composterId : undefined,
    onCloseDirect: commands.closeDirectComposter,
  };
}

// Opens the notes of an item, unless the work could not be read; a phone's screen offers them all the same.
function pageNotes(
  { model, shown, data, commands }: WorkspaceActualStateParts,
  t: Translator,
): ActualStateProps['onNotes'] {
  const phoneScreen = shown.phoneLayout && !!model.phoneFocus;
  if (data.workError && !phoneScreen) return undefined;
  return (target, mode, origin) =>
    commands.openNotes(
      {
        target,
        startInForm: mode === 'new',
        backLabel: phoneScreen && model.gardenView === 'seedbed' ? t('phone.backToSeedbed') : undefined,
      },
      origin,
    );
}
