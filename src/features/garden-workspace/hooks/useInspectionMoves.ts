/*
 * What Actual state inspects: a day, an activity opened from the calendar, a record, or the
 * result of a dialog. Only the latest read is shown, and an activity opened from the
 * calendar remembers the day to go back to.
 */

import type { PlannedTask } from '@/domain/activities/gardenTimeline';
import type { WorkEvent } from '@/domain/activities/workModel';
import type { BedFocus, GardenInspection } from '@/features/actual-state/utils/gardenInspection';
import type { WorkspaceAction, WorkspaceEvent } from '@/features/garden-workspace/types/workspaceModel';
import type { Workspace } from '@/features/garden-workspace/types/workspaceTypes';
import { viewForInspection } from '@/features/garden-workspace/utils/workspaceModel';
import { readDate } from '@/features/garden-workspace/utils/workspaceReads';
import { loadRecord } from '@/features/records/api/recordRepository';
import type { GardenWorkspaceView } from '@/shared/navigation/address';
import { parseDay } from '@/shared/units/days';

export type InspectionMoves = {
  /** Reads an inspection and shows it, as the event `shownAs` makes of it (only the inspection by default). */
  inspect: (
    operation: () => Promise<GardenInspection>,
    shownAs?: (value: GardenInspection) => WorkspaceEvent,
  ) => Promise<void>;
  showDate: (date: string, values?: readonly WorkEvent[]) => void;
  openActivity: (
    operation: () => Promise<GardenInspection>,
    activity?: PlannedTask['activityType'],
    keepBed?: BedFocus,
    options?: { fromCalendar?: boolean },
  ) => void;
  returnToCalendarDay: (date: string) => void;
  showCalendarRecord: (event: WorkEvent) => void;
  /** Shows what a dialog saved, where it was opened. */
  showResult: (selection: GardenInspection, surface?: WorkspaceAction['surface']) => void;
  changeGardenView: (next: GardenWorkspaceView) => void;
  openPhoneMap: (view: GardenWorkspaceView, bedId?: string) => void;
  openPhoneComposter: (id: string) => void;
  closeInspectionCalendar: () => void;
  toggleInspectionCalendar: () => void;
};

/** Moves within Actual state. */
export function useInspectionMoves(ws: Workspace): InspectionMoves {
  const { metadata, events, inspection, gardenView, activityReturn, action, request, send } = ws;
  const { setReading, clearError } = ws;

  async function inspect(operation: () => Promise<GardenInspection>, shownAs = inspected) {
    const id = ws.nextInspectionRequest();
    setReading(true);
    clearError();
    try {
      const next = await operation();
      if (ws.isAlive() && id === ws.inspectionRequest()) send(shownAs(next));
    } catch (problem) {
      if (ws.isAlive() && id === ws.inspectionRequest()) ws.fail(problem);
    } finally {
      if (ws.isAlive() && id === ws.inspectionRequest()) setReading(false);
    }
  }

  function showDate(date: string, values = events) {
    if (parseDay(date))
      void inspect(
        () => readDate(metadata.id, date, values),
        (next) => ({ type: 'dayShown', inspection: next }),
      );
  }

  function openActivity(
    operation: () => Promise<GardenInspection>,
    activity?: PlannedTask['activityType'],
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
      () => readDate(metadata.id, date, events),
      (next) => ({ type: 'calendarDayReturned', inspection: next }),
    );
  }

  function showCalendarRecord(event: WorkEvent) {
    void inspect(
      async () => ({ kind: 'recorded', date: event.date, event: await loadRecord(metadata.id, event.id) }),
      (next) => ({ type: 'calendarRecordShown', inspection: next }),
    );
  }

  function showResult(selection: GardenInspection, surface?: WorkspaceAction['surface']) {
    if (surface === 'phone') return;
    if (surface === 'full') {
      ws.setFullSelection((current) => current && { ...current, value: selection });
    } else {
      ws.nextInspectionRequest();
      setReading(false);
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
    if (!actualRecord?.document.composters?.some((bin) => bin.id === id)) return;
    ws.nextInspectionRequest();
    setReading(false);
    clearError();
    send({
      type: 'phoneComposterOpened',
      composterId: id,
      inspection: { kind: 'recorded', date: ws.today, event: actualRecord, latestOfDay: true },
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
