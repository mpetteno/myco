/*
 * What Actual state inspects: a day, an activity opened from the calendar, a record, or the
 * result of a dialog. Only the latest read is shown, and an activity opened from the
 * calendar remembers the day to go back to.
 */

import type { ListedRecord } from '@/domain/activities/activities';
import type { Activity } from '@/domain/activities/gardenTimeline';
import type { BedFocus, GardenInspection } from '@/features/actual-state/utils/gardenInspection';
import type { WorkspaceAction, WorkspaceEvent } from '@/features/garden-workspace/types/workspaceModel';
import type { WorkspaceState, WorkspaceSteps } from '@/features/garden-workspace/types/workspaceTypes';
import { viewForInspection } from '@/features/garden-workspace/utils/workspaceModel';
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
  | 'fail'
  | 'fullSelectionShows'
  | 'gardenView'
  | 'inspection'
  | 'inspectionCalendar'
  | 'isAlive'
  | 'metadata'
  | 'page'
  | 'send'
  | 'today'
> &
  Pick<WorkspaceSteps, 'request'>;

export type InspectionMoves = {
  /** The read of the day shown: whether it runs, and whether another started since a mark. */
  dayRead: DayRead;
  /** Reads an inspection and shows it, as the event `shownAs` makes of it (only the inspection by default). */
  inspect: (
    operation: () => Promise<GardenInspection>,
    shownAs?: (value: GardenInspection) => WorkspaceEvent,
  ) => Promise<void>;
  showDate: (date: string, values?: readonly ListedRecord[]) => void;
  openActivity: (
    operation: () => Promise<GardenInspection>,
    activity?: Activity['activityType'],
    keepBed?: BedFocus,
    options?: { fromCalendar?: boolean },
  ) => void;
  returnToCalendarDay: (date: string) => void;
  showCalendarRecord: (record: ListedRecord) => void;
  /** Shows what a dialog saved, where it was opened. */
  showResult: (selection: GardenInspection, surface?: WorkspaceAction['surface']) => void;
  changeGardenView: (next: GardenWorkspaceView) => void;
  openPhoneMap: (view: GardenWorkspaceView, bedId?: string) => void;
  openPhoneComposter: (id: string) => void;
  closeInspectionCalendar: () => void;
  toggleInspectionCalendar: () => void;
};

/** Moves within Actual state. */
export function useInspectionMoves(ws: Parts): InspectionMoves {
  const { metadata, records, inspection, gardenView, activityReturn, action, request, send } = ws;
  const { clearError } = ws;
  const { run, replace, ...dayRead } = useDayRead(metadata.id, ws.isAlive);

  function inspect(operation: () => Promise<GardenInspection>, shownAs = inspected) {
    clearError();
    return run(operation, (next) => send(shownAs(next)), ws.fail);
  }

  function showDate(date: string, values = records) {
    if (parseDay(date))
      void inspect(
        () => readDate(metadata.id, date, values),
        (next) => ({ type: 'dayShown', inspection: next }),
      );
  }

  function openActivity(
    operation: () => Promise<GardenInspection>,
    activity?: Activity['activityType'],
    keepBed?: BedFocus,
    { fromCalendar = false }: { fromCalendar?: boolean } = {},
  ) {
    void inspect(operation, (next) => ({
      type: 'activityShown',
      inspection: next,
      activity,
      keepBedId: keepBed?.id,
      fromCalendar,
    }));
  }

  function returnToCalendarDay(date: string) {
    if (!activityReturn) return showDate(date);
    void inspect(
      () => readDate(metadata.id, date, records),
      (next) => ({ type: 'calendarDayReturned', inspection: next }),
    );
  }

  function showCalendarRecord(record: ListedRecord) {
    void inspect(
      async () => ({ kind: 'recorded', date: record.date, record: await loadRecord(metadata.id, record.id) }),
      (next) => ({ type: 'calendarRecordShown', inspection: next }),
    );
  }

  function showResult(selection: GardenInspection, surface?: WorkspaceAction['surface']) {
    if (surface === 'phone') return;
    if (surface === 'full') {
      ws.fullSelectionShows(selection);
    } else {
      replace();
      send({ type: 'resultShown', inspection: selection });
    }
  }

  function changeGardenView(next: GardenWorkspaceView) {
    if (next === gardenView) return;
    request(() => {
      send({ type: 'viewChanged', view: next });
      if (ws.page === 'inspect' && next === 'layout' && viewForInspection(inspection) === 'seedbed')
        showDate(inspection.date);
    });
  }

  function openPhoneMap(view: GardenWorkspaceView, bedId?: string) {
    send({ type: 'phoneMapOpened', view, bedId, bed: ws.actualGarden.beds.find((bed) => bed.id === bedId) });
    showDate(ws.today);
  }

  function openPhoneComposter(id: string) {
    const { actualRecord } = ws;
    if (!actualRecord?.scene.composters?.some((bin) => bin.id === id)) return;
    replace();
    clearError();
    send({
      type: 'phoneComposterOpened',
      composterId: id,
      inspection: { kind: 'recorded', date: ws.today, record: actualRecord, latestOfDay: true },
    });
  }

  function closeInspectionCalendar() {
    if (action?.surface === 'inspection') request(() => send({ type: 'inspectionCalendarClosed' }));
    else send({ type: 'inspectionCalendarClosed' });
  }

  function toggleInspectionCalendar() {
    if (ws.inspectionCalendar || action?.surface === 'inspection') closeInspectionCalendar();
    else send({ type: 'inspectionCalendarOpened' });
  }

  return {
    dayRead,
    inspect,
    showDate,
    openActivity,
    returnToCalendarDay,
    showCalendarRecord,
    showResult,
    changeGardenView,
    openPhoneMap,
    openPhoneComposter,
    closeInspectionCalendar,
    toggleInspectionCalendar,
  };
}

// A read answered shows its inspection, and changes nothing else.
function inspected(inspection: GardenInspection): WorkspaceEvent {
  return { type: 'inspected', inspection };
}
