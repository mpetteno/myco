/*
 * What the garden workspace shows of the server's data: the garden as its settings last saved
 * it, its work, its seedbed, and the garden as its latest record left it. The last three come
 * from the store's queries, read while the workspace is shown, so the store reads them again
 * when the window gets its focus back once they are a minute old. A failure shows when there is
 * nothing to show, or when a read the workspace asked for failed and nothing was read since; a
 * read the store makes on its own fails quietly. A save of the workspace puts what it answered
 * in the work's copy, and the refresh after it reads the rest; no refresh follows an unplan. See docs/architecture.md, "Loaded data".
 */

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { use, useRef, useState } from 'react';

import type { Activity } from '@/domain/activities/activities';
import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import type { ListedRecord, RecordWithScene } from '@/domain/records/records';
import { latestRecorded, sameRecord } from '@/domain/records/records';
import type { WorkspaceActual, WorkspaceWork } from '@/features/garden-workspace/types/workspaceTypes';
import { readNow, settled, shownFailure } from '@/features/garden-workspace/utils/askedReads';
import type { Failure } from '@/features/garden-workspace/utils/askedReads';
import type { RecordHistory } from '@/features/garden-workspace/utils/workspaceReads';
import {
  latestRecordKey,
  latestRecordQuery,
  otherGardensWork,
  recordsKey,
  workKey,
  workQuery,
} from '@/features/records/api/queries';
import type { GardenWork } from '@/features/records/api/queries';
import { loadRecord } from '@/features/records/api/recordRepository';
import { seedbedKey, seedbedQuery } from '@/features/seedbed/api/queries';
import { errorText, toDataError } from '@/shared/errors/dataError';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { ScreenShownScope } from '@/shared/navigation/ScreenShownScope';
import { sameData } from '@/shared/types/sameData';
import { localDay } from '@/shared/units/days';

/** What the workspace shows of the server's data, and the reads it asks for. */
export type WorkspaceData = WorkspaceActual & Omit<WorkspaceWork, 'today'>;

const NO_ACTIVITIES: readonly Activity[] = [];
const NO_EVENTS: readonly ListedRecord[] = [];

// The read of a record also names the record it read.
type RecordFailure = Failure & { readonly recordId: string; readonly version: number };

// What `followRecords` compares: each record's id, version and whether it is deleted.
type RecordsShape = readonly (readonly [string, number, boolean])[] | undefined;

type Asked = {
  readonly work?: Failure;
  readonly seedbed?: Failure;
  readonly record?: RecordFailure;
};

/** The workspace's data for `garden` on `today`, and the reads it asks for. */
export function useWorkspaceData(openedGarden: SavedGarden, today: string): WorkspaceData {
  const { t } = useI18n();
  const shown = use(ScreenShownScope);
  const client = useQueryClient();
  const gardenId = openedGarden.id;
  const [garden, setGarden] = useState(openedGarden);
  const [asked, setAsked] = useState<Asked>({});
  const work = useQuery({ ...workQuery(gardenId), enabled: shown });
  const seedbed = useQuery({ ...seedbedQuery(gardenId), enabled: shown });
  // The work on screen, and when it was read. A save's change shows at once, as does a read that
  // changed nothing; any other read, the first one too, shows when `showStoredWork` is called.
  const [onScreen, setOnScreen] = useState<{ data?: GardenWork; at: number }>({ at: 0 });
  const showNow = work.data === onScreen.data || work.dataUpdatedAt === onScreen.at;
  if (showNow && (work.data !== onScreen.data || work.dataUpdatedAt !== onScreen.at))
    setOnScreen({ data: work.data, at: work.dataUpdatedAt });
  const records = onScreen.data?.records ?? NO_EVENTS;
  const latest = latestRecorded(records, today);
  const latestVersion = latest?.version ?? 1;
  const record = useQuery({
    ...latestRecordQuery(gardenId, latest?.id ?? '', latestVersion),
    enabled: shown && !!latest,
  });
  // While a newer record is read, or when its read failed, the last one read stays on screen.
  const [lastRecord, setLastRecord] = useState<RecordWithScene>();
  if (record.data && record.data !== lastRecord) setLastRecord(record.data);

  const workFailure = shownFailure(work, asked.work);
  const recordAsked = askedOf(asked.record, latest);
  const recordFailure = latest ? shownFailure(record, recordAsked) : undefined;
  const actualRecord = latest ? (record.data ?? lastRecord) : undefined;

  function changeWork(change: (current: GardenWork) => GardenWork) {
    // What a save answered is no newer read: the copy stays as old as its last read.
    const updatedAt = client.getQueryState(workKey(gardenId))?.dataUpdatedAt;
    client.setQueryData<GardenWork>(workKey(gardenId), (current) => current && change(current), { updatedAt });
  }

  // The records with their scenes are read apart: when the records the workspace lists change, by a
  // save or by any read, the records are marked out of date, and those on screen are read again.
  // The ref holds the records they were last marked for; the first records shown mark nothing.
  const recordsFollow = useRef<RecordsShape>(undefined);
  function followRecords() {
    const shown = recordsShape(client.getQueryData<GardenWork>(workKey(gardenId))?.records);
    const before = recordsFollow.current;
    recordsFollow.current = shown;
    if (before === undefined || sameData(before, shown)) return;
    void client.invalidateQueries({ queryKey: recordsKey(gardenId) });
  }

  function showStoredWork() {
    const state = client.getQueryState<GardenWork>(workKey(gardenId));
    setOnScreen({ data: state?.data, at: state?.dataUpdatedAt ?? 0 });
    followRecords();
  }

  async function readWork(first: boolean): Promise<readonly ListedRecord[] | undefined> {
    const readingWork = readNow(client, { queryKey: workKey(gardenId), exact: true }, first).then(() =>
      client.fetchQuery(workQuery(gardenId)),
    );
    const readingSeedbed = readNow(client, { queryKey: seedbedKey(gardenId), exact: true }, first).then(() =>
      client.fetchQuery(seedbedQuery(gardenId)),
    );
    const [workRead, seedbedRead] = await Promise.all([settled(readingWork), settled(readingSeedbed)]);
    setAsked((current) => ({ ...current, work: workRead.failure, seedbed: seedbedRead.failure }));
    return workRead.value?.records;
  }

  async function readLatestRecord(shownRecords: readonly ListedRecord[], first: boolean) {
    // A request works the day out when it starts.
    const record = latestRecorded(shownRecords, localDay());
    if (!record) {
      setAsked((current) => ({ ...current, record: undefined }));
      return undefined;
    }
    const version = record.version;
    const problem = await readNow(
      client,
      { queryKey: latestRecordKey(gardenId, record.id, version), exact: true },
      first,
    )
      .then(() => client.fetchQuery(latestRecordQuery(gardenId, record.id, version)))
      .then(
        () => undefined,
        (failure: unknown) => toDataError(failure),
      );
    const failure = problem && { error: problem, at: Date.now(), recordId: record.id, version };
    setAsked((current) => ({ ...current, record: failure }));
    return problem;
  }

  async function fetchLatestRecord(storedRecords: readonly ListedRecord[]) {
    const record = latestRecorded(storedRecords, localDay());
    if (record) await client.fetchQuery(latestRecordQuery(gardenId, record.id, record.version));
  }

  function historyOf(listed: readonly ListedRecord[]): RecordHistory {
    const newest = latestRecorded(listed, localDay());
    return {
      gardenId,
      records: listed,
      readRecord: (record) =>
        record.id === newest?.id
          ? client.fetchQuery(latestRecordQuery(gardenId, record.id, record.version))
          : loadRecord(gardenId, record.id),
    };
  }

  return {
    garden,
    settingsSaved: (value) => setGarden(value),
    actualGarden: actualRecord ? { ...garden, ...actualRecord.scene, name: garden.name } : { ...garden, beds: [] },
    actualRecord,
    actualReadError: !!recordFailure,
    actualReadFailure: recordFailure ? errorText(recordFailure, t) : '',
    activities: onScreen.data?.activities ?? NO_ACTIVITIES,
    records,
    recordsNow: () => client.getQueryData<GardenWork>(workKey(gardenId))?.records ?? NO_EVENTS,
    seedbedEvents: seedbed.data,
    seedbedError: !!shownFailure(seedbed, asked.seedbed),
    workLoaded: onScreen.data !== undefined || work.status === 'error',
    workError: !!workFailure,
    workFailure: workFailure ? errorText(workFailure, t) : '',
    activitiesSaved: (saved) => {
      const ids = new Set(saved.map((activity) => activity.id));
      changeWork((current) => ({
        ...current,
        activities: [...current.activities.filter((activity) => !ids.has(activity.id)), ...saved],
      }));
    },
    activityChanged: (activity) =>
      changeWork((current) => ({
        ...current,
        activities: current.activities.map((item) => (item.id === activity.id ? activity : item)),
      })),
    activityRemoved: (id) =>
      changeWork((current) => ({
        ...current,
        activities: current.activities.filter((activity) => activity.id !== id),
      })),
    recordSaved: (record) => {
      changeWork((current) => ({
        ...current,
        records: [...current.records.filter((item) => item.id !== record.id), record],
      }));
      followRecords();
    },
    recordRemoved: (id) => {
      changeWork((current) => ({ ...current, records: current.records.filter((item) => item.id !== id) }));
      followRecords();
    },
    otherWorkChanged: () => void client.invalidateQueries({ predicate: otherGardensWork(gardenId) }),
    pendingRecords: work.data !== onScreen.data ? work.data?.records : undefined,
    pendingAt: work.data !== onScreen.data ? work.dataUpdatedAt : 0,
    showStoredWork,
    reads: { readWork, readLatestRecord, fetchLatestRecord, historyOf },
  };
}

// Which records there are, at which version, and which are deleted.
function recordsShape(records: readonly ListedRecord[] | undefined): RecordsShape {
  return records?.map((record) => [record.id, record.version, record.deleted]);
}

// The asked read's failure, when it read the latest record.
function askedOf(failure: RecordFailure | undefined, latest: ListedRecord | null): Failure | undefined {
  if (!failure || !latest) return undefined;
  return sameRecord({ id: failure.recordId, version: failure.version }, latest) ? failure : undefined;
}
