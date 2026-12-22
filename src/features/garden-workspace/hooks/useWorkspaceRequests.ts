/*
 * How the garden workspace talks to the backend: one change at a time, through useSave, a step
 * asked for while one runs saying so, each change keeping its request ids until it succeeds,
 * so a retry is the same request; the failure
 * of a step or a read kept as the failure and worded where it shows; and an answer dropped once
 * the workspace has gone (the day's read, useDayRead.ts, also drops one a newer read replaced).
 * Also the full calendar, whose reads follow the same rule.
 */

import { useEffect, useRef, useState } from 'react';

import type { CalendarEntry } from '@/domain/calendar/calendarEntries';
import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import type { ListedRecord } from '@/domain/records/records';
import type {
  FullCalendarSelection,
  WorkspaceChange,
  FullCalendarState,
  WorkspaceHistory,
  WorkspacePosition,
  WorkspaceProps,
  WorkspaceRequests,
} from '@/features/garden-workspace/types/workspaceTypes';
import { readEntry, readPhoneActivity } from '@/features/garden-workspace/utils/workspaceReads';
import { loadGarden } from '@/features/gardens/api/gardenRepository';
import { dataError, errorText, toDataError } from '@/shared/errors/dataError';
import type { DataError } from '@/shared/errors/dataError';
import { useChanged } from '@/shared/hooks/useChanged';
import { useLatest } from '@/shared/hooks/useLatest';
import { useSave } from '@/shared/hooks/useSave';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useWorkspaceNavigation } from '@/shared/navigation/workspaceNavigationContext';

type FullCalendarNeeds = Pick<WorkspaceRequests, 'isAlive'> &
  Pick<WorkspacePosition, 'send'> & { phoneLayout: boolean; garden: SavedGarden };

/** The requests of the workspace of one garden: the page is keyed by its garden (GardensWorkspace). */
export function useWorkspaceRequests(): WorkspaceRequests {
  const { t } = useI18n();
  const [failure, setFailure] = useState<DataError>();
  const alive = useRef(true);
  // Every change of the workspace, a save or a step, waits for the one being sent.
  const changes = useSave<WorkspaceChange, void>({
    name: 'garden workspace',
    requestIds: (change) => (change.key === undefined ? 0 : (change.ids ?? 1)),
    key: (change) => change.key ?? '',
    save: (change, ids) => {
      setFailure(undefined);
      return change.send(ids);
    },
  });

  useEffect(() => {
    // The ref lives as long as the workspace; the cleanup marks it gone, which drops late answers.
    const living = alive;
    living.current = true;
    return () => {
      living.current = false;
    };
  }, []);

  function showFailure(problem: unknown) {
    setFailure(toDataError(problem));
  }

  async function runExclusive(operation: () => Promise<void>) {
    const outcome = await changes.run({ send: operation });
    if (!alive.current) return;
    if (outcome.status === 'failed') showFailure(outcome.failure);
    // A step asked for while another change is saved does not run: as a Back held for the open draft's save.
    if (outcome.status === 'busy') showFailure(dataError('workspace.busy'));
  }

  return {
    busy: changes.pending,
    error: failure ? errorText(failure, t) : '',
    showFailure,
    clearError: () => setFailure(undefined),
    isAlive: () => alive.current,
    sendChange: changes.run,
    runExclusive,
  };
}

/** The full calendar, which the app opens and closes. */
export function useFullCalendar(
  props: WorkspaceProps,
  { phoneLayout, garden, isAlive, send }: FullCalendarNeeds,
): FullCalendarState {
  const navigation = useWorkspaceNavigation();
  const [fullCalendarVisited, setFullCalendarVisited] = useState(false);
  const [fullCalendarSelection, setFullCalendarSelection] = useState<FullCalendarSelection>();
  const fullCalendarOpen = props.fullCalendar.active;
  const fullCalendarOpenRef = useLatest(fullCalendarOpen);
  const latestEntryRead = useRef(0);

  if (useChanged([fullCalendarOpen]) && !fullCalendarOpen) {
    send({ type: 'fullCalendarClosed' });
    setFullCalendarSelection(undefined);
  }
  // Leaving the workspace drops the full calendar's late answers. The page is keyed by its garden
  // (GardensWorkspace), so it never sees another one.
  useEffect(
    () => () => {
      latestEntryRead.current++;
    },
    [],
  );

  function openFullCalendar() {
    setFullCalendarVisited(true);
    navigation.navigate('calendar');
  }

  function closeFullCalendar() {
    latestEntryRead.current++;
    setFullCalendarSelection(undefined);
    props.fullCalendar.onBack();
  }

  function leaveFullCalendar() {
    latestEntryRead.current++;
    setFullCalendarSelection(undefined);
    props.fullCalendar.onShowGarden();
  }

  async function openFullCalendarEntry(entry: CalendarEntry) {
    const id = ++latestEntryRead.current;
    const [value, entryGarden] = await Promise.all([
      phoneLayout ? readPhoneActivity(entry) : readEntry(entry),
      entry.gardenId === garden.id ? Promise.resolve(garden) : loadGarden(entry.gardenId),
    ]);
    if (isAlive() && fullCalendarOpenRef.current && id === latestEntryRead.current)
      setFullCalendarSelection({ garden: entryGarden, value, entry });
  }

  if (fullCalendarOpen && !fullCalendarVisited) setFullCalendarVisited(true);
  useEffect(() => {
    // An entry still being read must not be selected in a calendar that has been closed.
    if (!fullCalendarOpen) latestEntryRead.current++;
  }, [fullCalendarOpen]);

  return {
    fullCalendarOpen,
    fullCalendarVisited,
    fullCalendarSelection,
    fullCalendarSelectionShows: (value) => setFullCalendarSelection((current) => current && { ...current, value }),
    fullCalendarSelectionClosed: () => setFullCalendarSelection(undefined),
    openFullCalendar,
    closeFullCalendar,
    leaveFullCalendar,
    openFullCalendarEntry,
  };
}

/** The records' revision the upcoming work reads its review at, and the failure of the draft's save. */
export function useWorkspaceHistory(records: readonly ListedRecord[]): WorkspaceHistory {
  const [draftError, setDraftError] = useState<DataError | null>(null);
  // The upcoming work reads its review itself, again when the records change (until it moves onto
  // a query); the History panel reads the records, which the workspace marks (useWorkspaceData.ts).
  const recordsRevision = JSON.stringify(records.map((record) => [record.id, record.version, record.deleted]));
  const onSaveError = (failure: DataError | null) => setDraftError(failure);
  return { recordsRevision, draftError, onSaveError };
}
