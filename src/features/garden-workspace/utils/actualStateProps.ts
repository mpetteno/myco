/*
 * What Actual state and the calendar beside it are given, in their own shapes
 * (actual-state/types), from the workspace's values for that screen. What is drawn (the
 * header, the calendar panel, the statistics) is handed in by the component that draws it.
 */

import type { ReactNode } from 'react';

import { latestRecorded } from '@/domain/records/records';
import type { ListedRecord } from '@/domain/records/records';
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
import { isWholeDay } from '@/features/actual-state/utils/shownState';
import type { ShownState } from '@/features/actual-state/utils/shownState';
import type { WorkspaceActualStateParts } from '@/features/garden-workspace/types/workspaceScreens';
import type { EditorHeaderRenderer } from '@/features/layout-editor/garden/types/editorHeader';
import type { Translator } from '@/shared/i18n/i18n';

// What the component draws for the page, and the language its labels are in.
type PageSlots = {
  readonly renderHeader: EditorHeaderRenderer;
  /** The calendar panel when it is open. */
  readonly calendarPanel: ReactNode;
  readonly renderPlantStatistics: ActualStateRecords['renderPlantStatistics'];
  readonly renderAreaCare: ActualStateRecords['renderAreaCare'];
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
      onAddActivity: commands.addActivity,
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
    records: pageRecords(parts, slots),
    composters: pageComposters(parts, slots.t),
    onNotes: pageNotes(parts, slots.t),
  };
}

/** The four groups of the calendar beside Actual state: a day opens on the garden, an activity on its bed. */
export function actualStateCalendar({ model, shown, data, commands }: WorkspaceActualStateParts): CalendarPanelProps {
  const { activityReturn } = model;
  const { workLoaded, workError } = data;
  const bedId = model.focusedBed?.id;
  return {
    source: {
      shownState: model.shownState,
      bedId,
      entries: data.entries,
      records: data.records,
      garden: data.garden,
      // Care is asked of the garden as it stands now, so of no earlier state.
      care: data.latestRecordShown && { ...data.care, place: bedId === undefined ? undefined : { bedId } },
    },
    status: {
      visible: shown.actualStateVisible && shown.active && workLoaded && !workError,
      busy: data.busy || data.reading,
      reading: !workLoaded || data.reading,
      refreshing: data.refreshing,
      historyReady: workLoaded && !workError,
      unread: dayUnread(model.shownState, data.records),
    },
    navigation: {
      onDay: commands.showDate,
      onToday: commands.showToday,
      onBackToDay: singledOut(model.shownState)
        ? () => commands.returnToCalendarDay(activityReturn?.date ?? model.shownState.date)
        : undefined,
      onEntry: commands.openEntry,
    },
    panel: {
      onRefresh: commands.refreshDay,
      onClose: commands.closeCalendar,
      onFullCalendar: commands.openFullCalendar,
      onAdd: commands.addActivity,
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

// The recorded garden: outcomes and a bed's name are saved on the latest record, once the work has been read.
function pageRecords(
  { model, data, commands }: WorkspaceActualStateParts,
  { renderPlantStatistics, renderAreaCare }: Pick<PageSlots, 'renderPlantStatistics' | 'renderAreaCare'>,
): ActualStateRecords {
  const { workLoaded, workError } = data;
  const latest = workLoaded && !workError ? data.latestRecordShown : undefined;
  return {
    currentLayout: data.currentRecord ?? undefined,
    onPlantOutcome: latest && ((bedId, details) => commands.savePlantOutcome(latest, bedId, details)),
    onBedName: latest && ((rename) => commands.saveBedName(latest, rename)),
    renderPlantStatistics,
    renderAreaCare,
    onReloadPlants: () => void commands.refreshToday(),
    onReadDayAgain: dayUnread(model.shownState, data.records) ? commands.refreshDay : undefined,
  };
}

// Whether the day shows nothing though a record stands on or before it: its read failed, and the
// day has no garden to say so with.
function dayUnread(shownState: ShownState, records: readonly ListedRecord[]): boolean {
  return shownState.kind === 'empty' && !!latestRecorded(records, shownState.date);
}

// Composters: a phone opens one straight from the recap.
function pageComposters({ model, shown, commands }: WorkspaceActualStateParts, t: Translator): ActualStateComposters {
  return {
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

// Whether one record or activity is shown on its own, so there is a whole day to go back to.
function singledOut(shownState: ShownState): boolean {
  return shownState.kind !== 'empty' && !isWholeDay(shownState);
}
