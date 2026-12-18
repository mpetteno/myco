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

import { isCancelledError, useQuery, useQueryClient } from '@tanstack/react-query';
import { use, useState } from 'react';

import { latestRecorded } from '@/domain/activities/gardenTimeline';
import type { PlannedTask } from '@/domain/activities/gardenTimeline';
import type { WorkEvent } from '@/domain/activities/workModel';
import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import type { GardenEventSnapshot } from '@/domain/records/gardenHistory';
import type { WorkspaceActual, WorkspaceWork } from '@/features/garden-workspace/types/workspaceTypes';
import { latestRecordKey, latestRecordQuery, workKey, workQuery } from '@/features/records/api/queries';
import type { GardenWork } from '@/features/records/api/queries';
import { seedbedKey, seedbedQuery } from '@/features/seedbed/api/queries';
import { errorText, toDataError } from '@/shared/errors/dataError';
import type { DataError } from '@/shared/errors/dataError';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { ScreenShownScope } from '@/shared/navigation/ScreenShownScope';

/** What the workspace shows of the server's data, and the reads it asks for. */
export type WorkspaceData = WorkspaceActual & Omit<WorkspaceWork, 'today'>;

const NO_TASKS: readonly PlannedTask[] = [];
const NO_EVENTS: readonly WorkEvent[] = [];

// How a read the workspace asked for failed, and when: a read that answers later hides it.
type Failure = { readonly error: DataError; readonly at: number };

// The read of a record also names the record it read.
type RecordFailure = Failure & { readonly recordId: string; readonly version: number };

type Asked = { readonly work?: Failure; readonly seedbed?: Failure; readonly record?: RecordFailure };

/** The workspace's data for `garden`, and the reads it asks for. */
export function useWorkspaceData(garden: SavedGarden): WorkspaceData {
  const { t } = useI18n();
  const shown = use(ScreenShownScope);
  const client = useQueryClient();
  const gardenId = garden.id;
  const [metadata, setMetadata] = useState(garden);
  const [asked, setAsked] = useState<Asked>({});
  const work = useQuery({ ...workQuery(gardenId), enabled: shown });
  const seedbed = useQuery({ ...seedbedQuery(gardenId), enabled: shown });
  // The work on screen, and when it was read. A save's change shows at once, as does the first
  // read and one that changed nothing; any other read shows when `showStoredWork` is called.
  const [onScreen, setOnScreen] = useState<{ data?: GardenWork; at: number }>({ at: 0 });
  const showNow = work.data === onScreen.data || !onScreen.data || work.dataUpdatedAt === onScreen.at;
  if (showNow && (work.data !== onScreen.data || work.dataUpdatedAt !== onScreen.at))
    setOnScreen({ data: work.data, at: work.dataUpdatedAt });
  const events = onScreen.data?.events ?? NO_EVENTS;
  const latest = latestRecorded(events);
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

  function showStoredWork() {
    const state = client.getQueryState<GardenWork>(workKey(gardenId));
    setOnScreen({ data: state?.data, at: state?.dataUpdatedAt ?? 0 });
  }

  async function readWork(first: boolean): Promise<readonly WorkEvent[] | undefined> {
    const [workRead, seedbedRead] = await Promise.allSettled([
      first ? client.fetchQuery(workQuery(gardenId)) : readWorkNow(),
      first ? client.fetchQuery(seedbedQuery(gardenId)) : readSeedbedNow(),
    ]);
    const at = Date.now();
    setAsked((current) => ({ ...current, work: failureOf(workRead, at), seedbed: failureOf(seedbedRead, at) }));
    showStoredWork();
    return workRead.status === 'fulfilled' ? workRead.value.events : undefined;
  }

  // Marks the copy out of date and reads it: when a newer read takes the place of this one, the
  // answer is that read's.
  function readWorkNow(): Promise<GardenWork> {
    return client
      .invalidateQueries({ queryKey: workKey(gardenId), exact: true }, { throwOnError: true })
      .catch(unlessReplaced)
      .then(() => client.fetchQuery(workQuery(gardenId)));
  }

  function readSeedbedNow() {
    return client
      .invalidateQueries({ queryKey: seedbedKey(gardenId), exact: true }, { throwOnError: true })
      .catch(unlessReplaced)
      .then(() => client.fetchQuery(seedbedQuery(gardenId)));
  }

  async function readLatestRecord(shownEvents: readonly WorkEvent[], first: boolean) {
    const event = latestRecorded(shownEvents);
    if (!event) {
      setAsked((current) => ({ ...current, record: undefined }));
      return undefined;
    }
    const version = event.eventVersion ?? 1;
    const marked = first
      ? Promise.resolve()
      : client.invalidateQueries(
          { queryKey: latestRecordKey(gardenId, event.id, version), exact: true },
          { throwOnError: true },
        );
    const problem = await marked
      .catch(unlessReplaced)
      .then(() => client.fetchQuery(latestRecordQuery(gardenId, event.id, version)))
      .then(
        () => undefined,
        (failure: unknown) => toDataError(failure),
      );
    const failure = problem && { error: problem, at: Date.now(), recordId: event.id, version };
    setAsked((current) => ({ ...current, record: failure }));
    return problem;
  }

  function prefetchLatestRecord(storedEvents: readonly WorkEvent[]) {
    const event = latestRecorded(storedEvents);
    if (!event) return Promise.resolve();
    return client.prefetchQuery(latestRecordQuery(gardenId, event.id, event.eventVersion ?? 1));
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
    workLoaded: work.status !== 'pending',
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
    eventSaved: (event) =>
      changeWork((current) => ({
        ...current,
        events: [...current.events.filter((item) => item.id !== event.id), event],
      })),
    eventRemoved: (id) =>
      changeWork((current) => ({ ...current, events: current.events.filter((item) => item.id !== id) })),
    pendingEvents: work.data !== onScreen.data ? work.data?.events : undefined,
    showStoredWork,
    reads: { readWork, readLatestRecord, prefetchLatestRecord },
  };
}

// A read replaced by a newer one is no failure: the newer one's answer counts.
function unlessReplaced(problem: unknown): void {
  if (!isCancelledError(problem)) throw problem;
}

// The asked read's failure, when it read the latest record.
function askedOf(failure: RecordFailure | undefined, latest: WorkEvent | null): Failure | undefined {
  if (!failure || !latest) return undefined;
  return failure.recordId === latest.id && failure.version === (latest.eventVersion ?? 1) ? failure : undefined;
}

// How an asked read ended: nothing when it answered.
function failureOf(read: PromiseSettledResult<unknown>, at: number): Failure | undefined {
  return read.status === 'rejected' ? { error: toDataError(read.reason), at } : undefined;
}

// The failure a screen shows: the last read's, when there is nothing to show; else the asked
// read's, until a read answers after it.
function shownFailure(
  read: { isError: boolean; data: unknown; error: unknown; dataUpdatedAt: number },
  asked: Failure | undefined,
): DataError | undefined {
  if (read.isError && read.data === undefined) return toDataError(read.error);
  return asked && read.dataUpdatedAt <= asked.at ? asked.error : undefined;
}
