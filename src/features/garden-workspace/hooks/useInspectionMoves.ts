/*
 * What Actual state inspects: a day, an activity opened from the calendar, a record, or the
 * result of a dialog. Only the latest read is shown, and an activity opened from the
 * calendar remembers the day to go back to.
 */

import type { PlannedTask } from '@/domain/activities/gardenTimeline';
import type { WorkEvent } from '@/domain/activities/workModel';
import { isSeedbedOnlyActivity } from '@/domain/seedbed/recordedSeedbed';
import { inspectionDocument } from '@/features/actual-state/utils/gardenInspection';
import type { BedFocus, GardenInspection } from '@/features/actual-state/utils/gardenInspection';
import type { WorkspaceAction } from '@/features/garden-workspace/types/workspaceModel';
import type { Workspace } from '@/features/garden-workspace/types/workspaceTypes';
import { areaActivityBed, viewForInspection } from '@/features/garden-workspace/utils/workspaceModel';
import { readDate } from '@/features/garden-workspace/utils/workspaceReads';
import { loadRecord } from '@/features/records/api/recordRepository';
import type { GardenWorkspaceView } from '@/shared/navigation/address';
import { parseDay } from '@/shared/units/days';

export type InspectionMoves = {
  /** Reads an inspection and shows it, with `onSelection` run once it is shown. */
  inspect: (
    operation: () => Promise<GardenInspection>,
    onSelection?: (value: GardenInspection) => void,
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
  const { metadata, events, inspection, gardenView, activityReturn, inspectionBed, action, request } = ws;
  const { setReading, setError, setInspection, setActivityReturn, setGardenView, setInspectionBed } = ws;
  const { setInspectionCalendar } = ws;

  async function inspect(operation: () => Promise<GardenInspection>, onSelection?: (value: GardenInspection) => void) {
    const id = ws.nextInspectionRequest();
    setReading(true);
    setError('');
    try {
      const next = await operation();
      if (ws.isAlive() && id === ws.inspectionRequest()) {
        setInspection(next);
        onSelection?.(next);
      }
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
        () => setActivityReturn(undefined),
      );
  }

  function openActivity(
    operation: () => Promise<GardenInspection>,
    activity?: PlannedTask['activityType'],
    keepBed?: BedFocus,
    { fromCalendar = false }: { fromCalendar?: boolean } = {},
  ) {
    void inspect(operation, (next) => {
      setActivityReturn(
        fromCalendar ? (activityReturn ?? { date: inspection.date, view: gardenView, bed: inspectionBed }) : undefined,
      );
      setGardenView(activity && isSeedbedOnlyActivity(activity) ? 'seedbed' : 'layout');
      setInspectionBed(areaActivityBed(next) ?? inspectionDocument(next)?.beds.find((bed) => bed.id === keepBed?.id));
    });
  }

  function returnToCalendarDay(date: string) {
    if (!activityReturn) return showDate(date);
    void inspect(
      () => readDate(metadata.id, date, events),
      () => {
        setGardenView(activityReturn.view);
        setInspectionBed(activityReturn.bed);
        setActivityReturn(undefined);
      },
    );
  }

  function showCalendarRecord(event: WorkEvent) {
    void inspect(
      async () => ({ kind: 'recorded', date: event.date, event: await loadRecord(metadata.id, event.id) }),
      () => {
        if (activityReturn) setInspectionBed(activityReturn.bed);
        setActivityReturn(undefined);
        setGardenView('layout');
      },
    );
  }

  function showResult(selection: GardenInspection, surface?: WorkspaceAction['surface']) {
    if (surface === 'phone') return;
    if (surface === 'full') {
      ws.setFullSelection((current) => current && { ...current, value: selection });
    } else {
      ws.nextInspectionRequest();
      setReading(false);
      setInspection(selection);
      setActivityReturn(undefined);
      setInspectionBed(areaActivityBed(selection));
      setGardenView(viewForInspection(selection));
      ws.setPage('inspect');
    }
  }

  function changeGardenView(next: GardenWorkspaceView) {
    if (next === gardenView) return;
    request(() => {
      setGardenView(next);
      setActivityReturn(undefined);
      if (next === 'seedbed') setInspectionBed(undefined);
      if (ws.page === 'inspect' && next === 'layout' && viewForInspection(inspection) === 'seedbed')
        showDate(inspection.date);
    });
  }

  function openPhoneMap(view: GardenWorkspaceView, bedId?: string) {
    setInspectionBed(ws.actualGarden.beds.find((bed) => bed.id === bedId));
    setInspectionCalendar(false);
    setGardenView(view);
    ws.setPhoneInspection({ bedId });
    showDate(ws.today);
  }

  function openPhoneComposter(id: string) {
    const { actualRecord } = ws;
    if (!actualRecord?.document.composters?.some((bin) => bin.id === id)) return;
    ws.nextInspectionRequest();
    setReading(false);
    setError('');
    setActivityReturn(undefined);
    setInspectionBed(undefined);
    setInspectionCalendar(false);
    setGardenView('layout');
    setInspection({ kind: 'recorded', date: ws.today, event: actualRecord });
    ws.setPhoneInspection({ composterId: id });
  }

  function closeInspectionCalendar() {
    if (action?.surface === 'inspection')
      request(() => {
        ws.setAction(undefined);
        setInspectionCalendar(false);
      });
    else setInspectionCalendar(false);
  }

  function toggleInspectionCalendar() {
    if (ws.inspectionCalendar || action?.surface === 'inspection') closeInspectionCalendar();
    else setInspectionCalendar(true);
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
