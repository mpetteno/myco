/*
 * How the garden workspace talks to the backend: one request at a time, each with a token
 * that stays the same on a retry, and an answer dropped once the workspace has gone or a
 * newer read has started. Also the full calendar, whose reads follow the same rule.
 */

import { useCallback, useEffect, useRef, useState } from 'react';

import type { WorkEntry, WorkEvent } from '@/domain/activities/workModel';
import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import { useDraftHistory } from '@/features/drafts/hooks/draftHistory';
import type {
  FullSelection,
  WorkspaceDialogs,
  WorkspaceFull,
  WorkspaceHistory,
  WorkspaceProps,
  WorkspaceRequests,
} from '@/features/garden-workspace/types/workspaceTypes';
import { readEntry, readPhoneActivity } from '@/features/garden-workspace/utils/workspaceReads';
import { loadGarden } from '@/features/gardens/api/gardenRepository';
import { errorText, toDataError } from '@/shared/errors/dataError';
import { useChanged } from '@/shared/hooks/useChanged';
import { useLatest } from '@/shared/hooks/useLatest';
import { useI18n } from '@/shared/i18n/I18nProvider';

type FullUse = Pick<WorkspaceRequests, 'isAlive'> &
  Pick<WorkspaceDialogs, 'setAction'> & { phone: boolean; metadata: SavedGarden };

/** The requests of the workspace of one garden. */
export function useWorkspaceRequests(gardenId: string): WorkspaceRequests {
  // The React Compiler cannot compile this: a `try` with `finally`.
  'use no memo';
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const busyRef = useRef(false);
  const generation = useRef(0);
  const alive = useRef(true);
  const tokens = useRef(new Map<string, string>());

  useEffect(() => {
    // Both refs live as long as the workspace; the cleanup marks it gone and drops late answers.
    const [living, requests] = [alive, generation];
    living.current = true;
    return () => {
      living.current = false;
      requests.current++;
    };
  }, [gardenId]);

  function token(key: string) {
    let value = tokens.current.get(key);
    if (!value) {
      value = crypto.randomUUID();
      tokens.current.set(key, value);
    }
    return value;
  }

  function fail(problem: unknown) {
    const failure = toDataError(problem);
    setError(errorText(failure, t));
  }

  async function run(operation: () => Promise<void>) {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError('');
    try {
      await operation();
    } catch (problem) {
      if (alive.current) fail(problem);
    } finally {
      busyRef.current = false;
      if (alive.current) setBusy(false);
    }
  }

  return {
    busy,
    reading,
    setReading,
    refreshing,
    setRefreshing,
    error,
    setError,
    isBusy: () => busyRef.current,
    isAlive: () => alive.current,
    inspectionRequest: () => generation.current,
    nextInspectionRequest: () => ++generation.current,
    token,
    forgetToken: (key) => tokens.current.delete(key),
    fail,
    run,
  };
}

/** The full calendar, which the app opens and closes. */
export function useFullCalendar(
  props: WorkspaceProps,
  { phone, metadata, isAlive, setAction }: FullUse,
): WorkspaceFull {
  const [fullVisit, setFullVisit] = useState(false);
  const [fullRevision, setFullRevision] = useState(0);
  const [fullSelection, setFullSelection] = useState<FullSelection>();
  const fullOpen = props.fullCalendar.active;
  const fullOpenRef = useLatest(fullOpen);
  const fullGeneration = useRef(0);

  if (useChanged([fullOpen]) && !fullOpen) {
    setAction((current) => (current?.surface === 'full' ? undefined : current));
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
  const historyRevision = JSON.stringify(events.map((event) => [event.id, event.eventVersion, event.deleted]));
  const draftHistory = useDraftHistory(gardenId, historyRevision, historyRequested, today);
  const onSaveError = useCallback((value: string | null) => setDraftError(value), []);
  return { draftHistory, requestHistory, historyRevision, draftError, onSaveError };
}
