/*
 * How the garden workspace talks to the backend: one change at a time, through useSave, each
 * change keeping its request ids until it succeeds, so a retry is the same request; the failure
 * of a step or a read kept as the failure and worded where it shows; and an answer dropped once
 * the workspace has gone or a newer read has started. Also the full calendar, whose reads
 * follow the same rule.
 */

import { useCallback, useEffect, useRef, useState } from 'react';

import type { WorkEntry, WorkEvent } from '@/domain/activities/workModel';
import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import { useDraftHistory } from '@/features/drafts/hooks/draftHistory';
import type {
  FullSelection,
  WorkspaceChange,
  WorkspaceFull,
  WorkspaceHistory,
  WorkspaceNavigation,
  WorkspaceProps,
  WorkspaceRequests,
} from '@/features/garden-workspace/types/workspaceTypes';
import { readEntry, readPhoneActivity } from '@/features/garden-workspace/utils/workspaceReads';
import { loadGarden } from '@/features/gardens/api/gardenRepository';
import { errorText, toDataError } from '@/shared/errors/dataError';
import type { DataError } from '@/shared/errors/dataError';
import { useChanged } from '@/shared/hooks/useChanged';
import { useLatest } from '@/shared/hooks/useLatest';
import { useSave } from '@/shared/hooks/useSave';
import { useI18n } from '@/shared/i18n/I18nProvider';

type FullUse = Pick<WorkspaceRequests, 'isAlive'> &
  Pick<WorkspaceNavigation, 'send'> & { phone: boolean; metadata: SavedGarden };

/** The requests of the workspace of one garden. */
export function useWorkspaceRequests(gardenId: string): WorkspaceRequests {
  const { t } = useI18n();
  const [reading, setReading] = useState(false);
  const [failure, setFailure] = useState<DataError>();
  const generation = useRef(0);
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
    // Both refs live as long as the workspace; the cleanup marks it gone and drops late answers.
    const [living, requests] = [alive, generation];
    living.current = true;
    return () => {
      living.current = false;
      requests.current++;
    };
  }, [gardenId]);

  function fail(problem: unknown) {
    setFailure(toDataError(problem));
  }

  async function run(operation: () => Promise<void>) {
    const outcome = await changes.run({ send: operation });
    if (outcome.status === 'failed' && alive.current) fail(outcome.failure);
  }

  return {
    busy: changes.pending,
    reading,
    setReading,
    error: failure ? errorText(failure, t) : '',
    fail,
    clearError: () => setFailure(undefined),
    isAlive: () => alive.current,
    inspectionRequest: () => generation.current,
    nextInspectionRequest: () => ++generation.current,
    sendChange: changes.run,
    run,
  };
}

/** The full calendar, which the app opens and closes. */
export function useFullCalendar(props: WorkspaceProps, { phone, metadata, isAlive, send }: FullUse): WorkspaceFull {
  const [fullVisit, setFullVisit] = useState(false);
  const [fullRevision, setFullRevision] = useState(0);
  const [fullSelection, setFullSelection] = useState<FullSelection>();
  const fullOpen = props.fullCalendar.active;
  const fullOpenRef = useLatest(fullOpen);
  const fullGeneration = useRef(0);

  if (useChanged([fullOpen]) && !fullOpen) {
    send({ type: 'fullCalendarClosed' });
    setFullSelection(undefined);
  }
  useEffect(
    () => () => {
      fullGeneration.current++;
    },
    [props.garden.id],
  );

  function openFullCalendar() {
    setFullVisit(true);
    props.onOpenCalendar();
  }

  function closeFullCalendar() {
    fullGeneration.current++;
    setFullSelection(undefined);
    props.fullCalendar.onBack();
  }

  function leaveFullCalendar() {
    fullGeneration.current++;
    setFullSelection(undefined);
    props.fullCalendar.onShowGarden();
  }

  async function openFullEntry(entry: WorkEntry) {
    const id = ++fullGeneration.current;
    const [value, garden] = await Promise.all([
      phone ? readPhoneActivity(entry) : readEntry(entry),
      entry.gardenId === metadata.id ? Promise.resolve(metadata) : loadGarden(entry.gardenId),
    ]);
    if (isAlive() && fullOpenRef.current && id === fullGeneration.current) setFullSelection({ garden, value, entry });
  }

  if (fullOpen && !fullVisit) setFullVisit(true);
  useEffect(() => {
    // An entry still being read must not be selected in a calendar that has been closed.
    if (!fullOpen) fullGeneration.current++;
  }, [fullOpen]);

  return {
    fullOpen,
    fullVisit,
    fullRevision,
    setFullRevision,
    fullSelection,
    setFullSelection,
    openFullCalendar,
    closeFullCalendar,
    leaveFullCalendar,
    openFullEntry,
  };
}

/** The recorded layouts the draft editor compares with, read once it asks, and the editor's save error. */
export function useWorkspaceHistory(gardenId: string, events: readonly WorkEvent[], today: string): WorkspaceHistory {
  const [historyRequested, setHistoryRequested] = useState(false);
  const [draftError, setDraftError] = useState<string | null>(null);
  const requestHistory = useCallback(() => setHistoryRequested(true), []);
  // The upcoming work reads its review itself, again when the events change (until it moves
  // onto a query); the records are marked when the events change.
  const historyRevision = JSON.stringify(events.map((event) => [event.id, event.eventVersion, event.deleted]));
  const draftHistory = useDraftHistory(gardenId, historyRequested, today);
  const onSaveError = useCallback((value: string | null) => setDraftError(value), []);
  return { draftHistory, requestHistory, historyRevision, draftError, onSaveError };
}
