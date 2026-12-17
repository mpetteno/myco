/*
 * Every record of a garden, read through the shared query: read again when the window gets its
 * focus back and the records are older than a minute, on retry, and when `revision` changes.
 * A hidden screen reads nothing and catches up when it is shown. A read that is made again,
 * or fails, keeps the last records on screen.
 * See docs/architecture.md, "Loaded data".
 */

import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { QueryClient } from '@tanstack/react-query';
import { useContext, useEffect } from 'react';

import type { GardenEventSnapshot } from '@/domain/records/gardenHistory';
import { recordsKey, recordsQuery } from '@/features/records/api/queries';
import { ScreenShownScope } from '@/shared/navigation/ScreenShownScope';

/** The garden's records as a screen reads them: the last ones loaded, and the state of the read. */
export type GardenRecordsState = {
  events: readonly GardenEventSnapshot[] | undefined;
  /** No answer has come yet. */
  loading: boolean;
  /** The read failed and there is nothing to show. */
  error: boolean;
  retry: () => void;
};

// The revision each garden's records were last read at, by store of loaded data. One for all
// readers: a reader mounted after a save reads the records again, though none was mounted then,
// and readers mounted together read them once.
const knownRevisions = new WeakMap<QueryClient, Map<string, string>>();

/**
 * The records of `gardenId`; nothing is read while it is undefined. `revision` names the
 * records the caller knows of: when it changes, a save was made and the records are read again.
 */
export function useGardenRecords(gardenId: string | undefined, revision: string): GardenRecordsState {
  const shown = useContext(ScreenShownScope);
  const client = useQueryClient();
  const { data, isPending, isError, refetch } = useQuery({
    ...recordsQuery(gardenId ?? ''),
    enabled: gardenId !== undefined && shown,
  });
  // The workspace's saves do not mark the query yet, so the revision they change does.
  useEffect(() => {
    if (gardenId === undefined) return;
    const known = knownRevisions.get(client) ?? new Map<string, string>();
    knownRevisions.set(client, known);
    const last = known.get(gardenId);
    known.set(gardenId, revision);
    if (last !== undefined && last !== revision) void client.invalidateQueries({ queryKey: recordsKey(gardenId) });
  }, [client, gardenId, revision]);
  return {
    events: data,
    loading: gardenId !== undefined && isPending,
    error: isError && data === undefined,
    retry: () => void refetch(),
  };
}
