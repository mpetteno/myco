/*
 * What Actual state shows: a day, an activity opened from the calendar, a record, or the
 * result of a dialog. Only the latest read is shown, and an activity opened from the
 * calendar remembers the day to go back to.
 */

import type { Activity } from '@/domain/activities/activities';
import type { ListedRecord } from '@/domain/records/records';
import type { BedFocus, ShownState } from '@/features/actual-state/utils/shownState';
import type { WorkspaceAction, WorkspaceEvent } from '@/features/garden-workspace/types/workspaceModel';
import type { WorkspaceState, WorkspaceSteps } from '@/features/garden-workspace/types/workspaceTypes';
import { viewForShownState } from '@/features/garden-workspace/utils/workspaceModel';
import { readDate } from '@/features/garden-workspace/utils/workspaceReads';
import { loadRecord } from '@/features/records/api/recordRepository';
import type { GardenWorkspaceView } from '@/shared/navigation/address';
import { parseDay } from '@/shared/units/days';

import { useDayRead } from './useDayRead';
import type { DayRead } from './useDayRead';

// The parts of the workspace this hook reads.
type Parts = Pick<
  WorkspaceState,
  | 'action'
  | 'activityReturn'
  | 'actualGarden'
  | 'actualRecord'
  | 'clearError'
  | 'records'
  | 'showFailure'
  | 'fullCalendarSelectionShows'
  | 'gardenView'
  | 'shownState'
  | 'actualStateCalendar'
  | 'isAlive'
  | 'garden'
  | 'page'
  | 'reads'
  | 'send'
  | 'today'
> &
  Pick<WorkspaceSteps, 'whenLeaveAllowed'>;

export type ActualStateMoves = {
  /** The read of the day shown: whether it runs, and whether another started since a mark. */
  dayRead: DayRead;
  /** Reads a shown state and shows it, as the event `shownAs` makes of it (only the state shown by default). */
  showState: (operation: () => Promise<ShownState>, shownAs?: (value: ShownState) => WorkspaceEvent) => Promise<void>;
  showDate: (date: string, values?: readonly ListedRecord[]) => void;
  openActivity: (
    operation: () => Promise<ShownState>,
    activity?: Activity['activityType'],
    keepBed?: BedFocus,
    options?: { fromCalendar?: boolean },
  ) => void;
  returnToCalendarDay: (date: string) => void;
  showCalendarRecord: (record: ListedRecord) => void;
  /** Shows what a dialog saved, where it was opened. */
  showResult: (selection: ShownState, surface?: WorkspaceAction['surface']) => void;
  changeGardenView: (next: GardenWorkspaceView) => void;
  openPhoneMap: (view: GardenWorkspaceView, bedId?: string) => void;
  openPhoneComposter: (id: string) => void;
  closeActualStateCalendar: () => void;
  toggleActualStateCalendar: () => void;
};

/** Moves within Actual state. */
export function useActualStateMoves(workspace: Parts): ActualStateMoves {
  const { garden, records, shownState, gardenView, activityReturn, action, whenLeaveAllowed, send } = workspace;
  const { clearError } = workspace;
  const { run, replace, ...dayRead } = useDayRead(garden.id, workspace.isAlive);

  function inspect(operation: () => Promise<ShownState>, shownAs = stateShown) {
    clearError();
    return run(operation, (next) => send(shownAs(next)), workspace.showFailure);
  }

  function showDate(date: string, values = records) {
    if (parseDay(date))
      void inspect(
        () => readDate(date, workspace.reads.historyOf(values)),
        (next) => ({ type: 'dayShown', shownState: next }),
      );
  }

  function openActivity(
    operation: () => Promise<ShownState>,
    activity?: Activity['activityType'],
    keepBed?: BedFocus,
    { fromCalendar = false }: { fromCalendar?: boolean } = {},
  ) {
    void inspect(operation, (next) => ({
      type: 'activityShown',
      shownState: next,
      activity,
      keepBedId: keepBed?.id,
      fromCalendar,
    }));
  }

  function returnToCalendarDay(date: string) {
    if (!activityReturn) return showDate(date);
    void inspect(
      () => readDate(date, workspace.reads.historyOf(records)),
      (next) => ({ type: 'calendarDayReturned', shownState: next }),
    );
  }

  function showCalendarRecord(record: ListedRecord) {
    void inspect(
      async () => ({ kind: 'recorded', date: record.date, record: await loadRecord(garden.id, record.id) }),
      (next) => ({ type: 'calendarRecordShown', shownState: next }),
    );
  }

  function showResult(selection: ShownState, surface?: WorkspaceAction['surface']) {
    if (surface === 'phone') return;
    if (surface === 'fullCalendar') {
      workspace.fullCalendarSelectionShows(selection);
    } else {
      replace();
      send({ type: 'resultShown', shownState: selection });
    }
  }

  function changeGardenView(next: GardenWorkspaceView) {
    if (next === gardenView) return;
    whenLeaveAllowed(() => {
      send({ type: 'viewChanged', view: next });
      if (workspace.page === 'actualState' && next === 'layout' && viewForShownState(shownState) === 'seedbed')
        showDate(shownState.date);
    });
  }

  function openPhoneMap(view: GardenWorkspaceView, bedId?: string) {
    send({ type: 'phoneMapOpened', view, bedId, bed: workspace.actualGarden.beds.find((bed) => bed.id === bedId) });
    showDate(workspace.today);
  }

  function openPhoneComposter(id: string) {
    const { actualRecord } = workspace;
    if (!actualRecord?.scene.composters?.some((composter) => composter.id === id)) return;
    replace();
    clearError();
    send({
      type: 'phoneComposterOpened',
      composterId: id,
      shownState: { kind: 'recorded', date: workspace.today, record: actualRecord, latestOfDay: true },
    });
  }

  function closeActualStateCalendar() {
    if (action?.surface === 'actualState') whenLeaveAllowed(() => send({ type: 'actualStateCalendarClosed' }));
    else send({ type: 'actualStateCalendarClosed' });
  }

  function toggleActualStateCalendar() {
    if (workspace.actualStateCalendar || action?.surface === 'actualState') closeActualStateCalendar();
    else send({ type: 'actualStateCalendarOpened' });
  }

  return {
    dayRead,
    showState: inspect,
    showDate,
    openActivity,
    returnToCalendarDay,
    showCalendarRecord,
    showResult,
    changeGardenView,
    openPhoneMap,
    openPhoneComposter,
    closeActualStateCalendar,
    toggleActualStateCalendar,
  };
}

// A read answered shows its state, and changes nothing else.
function stateShown(shownState: ShownState): WorkspaceEvent {
  return { type: 'stateShown', shownState };
}
