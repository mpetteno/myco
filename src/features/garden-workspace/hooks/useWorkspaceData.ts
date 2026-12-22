/*
 * What the garden workspace shows of the server's data: the garden as its settings last saved
 * it, its work, its seedbed, and the garden as its latest record left it. The last three come
 * from the store's queries, read while the workspace is shown, so the store reads them again
 * when the window gets its focus back once they are a minute old. A failure shows when there is
 * nothing to show, or when a read the workspace asked for failed and nothing was read since; a
 * read the store makes on its own fails quietly. Until the workspace's saves mark the queries
 * (Stage 6), a save puts what it answered in the work's copy, and the refresh after it reads the
 * rest; no refresh follows an unplan. See docs/architecture.md, "Loaded data".
 */

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { use, useRef, useState } from 'react';

import { latestRecorded, sameRecord } from '@/domain/activities/gardenTimeline';
import type { PlannedTask } from '@/domain/activities/gardenTimeline';
import type { WorkEvent } from '@/domain/activities/workModel';
import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import type { GardenEventSnapshot } from '@/domain/records/gardenHistory';
import type { WorkspaceActual, WorkspaceWork } from '@/features/garden-workspace/types/workspaceTypes';
import { readNow, settled, shownFailure } from '@/features/garden-workspace/utils/askedReads';
import type { Failure } from '@/features/garden-workspace/utils/askedReads';
import {
  latestRecordKey,
  latestRecordQuery,
  otherGardensWork,
  recordsKey,
  workKey,
  workQuery,
} from '@/features/records/api/queries';
import type { GardenWork } from '@/features/records/api/queries';
import { seedbedKey, seedbedQuery } from '@/features/seedbed/api/queries';
import { errorText, toDataError } from '@/shared/errors/dataError';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { ScreenShownScope } from '@/shared/navigation/ScreenShownScope';
import { localDay } from '@/shared/units/days';

/** What the workspace shows of the server's data, and the reads it asks for. */
export type WorkspaceData = WorkspaceActual & Omit<WorkspaceWork, 'today'>;

const NO_TASKS: readonly PlannedTask[] = [];
const NO_EVENTS: readonly WorkEvent[] = [];

// The read of a record also names the record it read.
type RecordFailure = Failure & { readonly recordId: string; readonly version: number };

type Asked = {
  readonly work?: Failure;
  readonly seedbed?: Failure;
  readonly record?: RecordFailure;
  /** When the records were last marked out of date. */
  readonly recordsMarkedAt?: number;
};

/** The workspace's data for `garden` on `today`, and the reads it asks for. */
export function useWorkspaceData(garden: SavedGarden, today: string): WorkspaceData {
  const { t } = useI18n();
  const shown = use(ScreenShownScope);
  const client = useQueryClient();
  const gardenId = garden.id;
  const [metadata, setMetadata] = useState(garden);
  const [asked, setAsked] = useState<Asked>({});
  const work = useQuery({ ...workQuery(gardenId), enabled: shown });
  const seedbed = useQuery({ ...seedbedQuery(gardenId), enabled: shown });
  // The work on screen, and when it was read. A save's change shows at once, as does a read that
  // changed nothing; any other read, the first one too, shows when `showStoredWork` is called.
  const [onScreen, setOnScreen] = useState<{ data?: GardenWork; at: number }>({ at: 0 });
  const showNow = work.data === onScreen.data || work.dataUpdatedAt === onScreen.at;
  if (showNow && (work.data !== onScreen.data || work.dataUpdatedAt !== onScreen.at))
    setOnScreen({ data: work.data, at: work.dataUpdatedAt });
  const events = onScreen.data?.events ?? NO_EVENTS;
  const latest = latestRecorded(events, today);
  const latestVersion = latest?.eventVersion ?? 1;
  const record = useQuery({
    ...latestRecordQuery(gardenId, latest?.id ?? '', latestVersion),
    enabled: shown && !!latest,
  });
  // While a newer record is read, or when its read failed, the last one read stays on screen.
  const [lastRecord, setLastRecord] = useState<GardenEventSnapshot>();
  if (record.data && record.data !== lastRecord) setLastRecord(record.data);

  const workFailure = shownFailure(work, asked.work);
  const recordAsked = askedOf(asked.record, latest);
  const actualRecord = latest ? (record.data ?? lastRecord) : undefined;

  function changeWork(change: (current: GardenWork) => GardenWork) {
    // What a save answered is no newer read: the copy stays as old as its last read.
    const updatedAt = client.getQueryState(workKey(gardenId))?.dataUpdatedAt;
    client.setQueryData<GardenWork>(workKey(gardenId), (current) => current && change(current), { updatedAt });
  }

  // The records are the layouts the events left: when the events the workspace shows change, by a
  // save or by any read, the records are marked out of date, and those on screen are read again.
  // The ref holds the events they were last marked for; the first events shown mark nothing.
  const recordsFollow = useRef<string>(undefined);
  function followEvents() {
    const shown = eventsShape(client.getQueryData<GardenWork>(workKey(gardenId))?.events);
    const before = recordsFollow.current;
    recordsFollow.current = shown;
    if (before === undefined || before === shown) return;
    void client.invalidateQueries({ queryKey: recordsKey(gardenId) });
    setAsked((current) => ({ ...current, recordsMarkedAt: Date.now() }));
  }

  function showStoredWork() {
    const state = client.getQueryState<GardenWork>(workKey(gardenId));
    setOnScreen({ data: state?.data, at: state?.dataUpdatedAt ?? 0 });
    followEvents();
  }

  async function readWork(first: boolean): Promise<readonly WorkEvent[] | undefined> {
    const readingWork = readNow(client, { queryKey: workKey(gardenId), exact: true }, first).then(() =>
      client.fetchQuery(workQuery(gardenId)),
    );
    const readingSeedbed = readNow(client, { queryKey: seedbedKey(gardenId), exact: true }, first).then(() =>
      client.fetchQuery(seedbedQuery(gardenId)),
    );
    const [workRead, seedbedRead] = await Promise.all([settled(readingWork), settled(readingSeedbed)]);
    setAsked((current) => ({ ...current, work: workRead.failure, seedbed: seedbedRead.failure }));
    return workRead.value?.events;
  }

  async function readLatestRecord(shownEvents: readonly WorkEvent[], first: boolean) {
    // A request works the day out when it starts.
    const event = latestRecorded(shownEvents, localDay());
    if (!event) {
      setAsked((current) => ({ ...current, record: undefined }));
      return undefined;
    }
    const version = event.eventVersion;
    const problem = await readNow(
      client,
      { queryKey: latestRecordKey(gardenId, event.id, version), exact: true },
      first,
    )
      .then(() => client.fetchQuery(latestRecordQuery(gardenId, event.id, version)))
      .then(
        () => undefined,
        (failure: unknown) => toDataError(failure),
      );
    const failure = problem && { error: problem, at: Date.now(), recordId: event.id, version };
    setAsked((current) => ({ ...current, record: failure }));
    return problem;
  }

  async function fetchLatestRecord(storedEvents: readonly WorkEvent[]) {
    const event = latestRecorded(storedEvents, localDay());
    if (event) await client.fetchQuery(latestRecordQuery(gardenId, event.id, event.eventVersion));
  }

  return {
    metadata,
    settingsSaved: (value) => setMetadata(value),
    actualGarden: actualRecord
      ? { ...metadata, ...actualRecord.document, name: metadata.name }
      : { ...metadata, beds: [] },
    actualRecord,
    actualReadError: !!latest && !!shownFailure(record, recordAsked),
    tasks: onScreen.data?.tasks ?? NO_TASKS,
    events,
    eventsNow: () => client.getQueryData<GardenWork>(workKey(gardenId))?.events ?? NO_EVENTS,
    seedbedEvents: seedbed.data,
    seedbedError: !!shownFailure(seedbed, asked.seedbed),
    workLoaded: onScreen.data !== undefined || work.status === 'error',
    workError: !!workFailure,
    workFailure: workFailure ? errorText(workFailure, t) : '',
    tasksSaved: (saved) => {
      const ids = new Set(saved.map((task) => task.id));
      changeWork((current) => ({
        ...current,
        tasks: [...current.tasks.filter((task) => !ids.has(task.id)), ...saved],
      }));
    },
    taskChanged: (task) =>
      changeWork((current) => ({
        ...current,
        tasks: current.tasks.map((item) => (item.id === task.id ? task : item)),
      })),
    taskRemoved: (id) =>
      changeWork((current) => ({ ...current, tasks: current.tasks.filter((task) => task.id !== id) })),
    eventSaved: (event) => {
      changeWork((current) => ({
        ...current,
        events: [...current.events.filter((item) => item.id !== event.id), event],
      }));
      followEvents();
    },
    eventRemoved: (id) => {
      changeWork((current) => ({ ...current, events: current.events.filter((item) => item.id !== id) }));
      followEvents();
    },
    otherWorkChanged: () => void client.invalidateQueries({ predicate: otherGardensWork(gardenId) }),
    recordsMarkedAt: asked.recordsMarkedAt ?? 0,
    pendingEvents: work.data !== onScreen.data ? work.data?.events : undefined,
    pendingAt: work.data !== onScreen.data ? work.dataUpdatedAt : 0,
    showStoredWork,
    reads: { readWork, readLatestRecord, fetchLatestRecord },
  };
}

// Which events there are, at which version, and which are deleted: what the records follow.
function eventsShape(events: readonly WorkEvent[] | undefined) {
  return JSON.stringify(events?.map((event) => [event.id, event.eventVersion, event.deleted]));
}

// The asked read's failure, when it read the latest record.
function askedOf(failure: RecordFailure | undefined, latest: WorkEvent | null): Failure | undefined {
  if (!failure || !latest) return undefined;
  return sameRecord({ id: failure.recordId, eventVersion: failure.version }, latest) ? failure : undefined;
}
