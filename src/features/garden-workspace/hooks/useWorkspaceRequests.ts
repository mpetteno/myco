/*
 * How the garden workspace talks to the backend: one change at a time, through useSave, a step
 * asked for while one runs saying so, each change keeping its request ids until it succeeds,
 * so a retry is the same request; the failure
 * of a step or a read kept as the failure and worded where it shows; and an answer dropped once
 * the workspace has gone (the day's read, useDayRead.ts, also drops one a newer read replaced).
 */

import { useEffect, useRef, useState } from 'react';

import type { ListedRecord } from '@/domain/records/records';
import type {
  WorkspaceChange,
  WorkspaceHistory,
  WorkspaceRequests,
} from '@/features/garden-workspace/types/workspaceTypes';
import { dataError, errorText, toDataError } from '@/shared/errors/dataError';
import type { DataError } from '@/shared/errors/dataError';
import { useSave } from '@/shared/hooks/useSave';
import { useI18n } from '@/shared/i18n/I18nProvider';

/** The requests of the workspace of one garden: the page is keyed by its garden (AppShell). */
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

/** The records' revision the upcoming work reads its review at, and the failure of the draft's save. */
export function useWorkspaceHistory(records: readonly ListedRecord[]): WorkspaceHistory {
  const [draftError, setDraftError] = useState<DataError | null>(null);
  // The upcoming work reads its review itself, again when the records change (until it moves onto
  // a query); the History panel reads the records, which the workspace marks (useWorkspaceData.ts).
  const recordsRevision = JSON.stringify(records.map((record) => [record.id, record.version, record.deleted]));
  const onSaveError = (failure: DataError | null) => setDraftError(failure);
  return { recordsRevision, draftError, onSaveError };
}
