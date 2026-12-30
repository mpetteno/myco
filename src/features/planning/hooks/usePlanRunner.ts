/*
 * How the plan of a draft talks to the backend: one request at a time, through useSave; each save
 * keeping its request id with the person's store until it succeeds or is refused, so a retry is
 * the same request; the failure kept as a value and worded where it shows. A read of the review
 * after a change runs the same way, but leaves nothing unsaved while it runs.
 */

import { useQueryClient } from '@tanstack/react-query';
import type { QueryKey } from '@tanstack/react-query';
import { useState } from 'react';

import { toDataError } from '@/shared/errors/dataError';
import type { DataError } from '@/shared/errors/dataError';
import { sendWithKeptIds, useSave } from '@/shared/hooks/useSave';

// What one run does. It answers false when it ended without doing what was asked, its reason shown.
// `marks` are the reads it changed, read again before it answers.
type PlanRun = { operation: () => Promise<boolean | void>; read?: boolean; marks?: readonly QueryKey[] };

export type PlanRunner = {
  /** A request runs, or a read after one: nothing else starts until it ends. */
  busy: boolean;
  /** What runs is a read: nothing is left to save while it does. */
  reading: boolean;
  /** Why the last run failed, or what the plan last refused; gone when the next run, not a read, starts. */
  failure: DataError | undefined;
  fail: (problem: unknown) => void;
  clearFailure: () => void;
  /**
   * Runs `operation` unless a run is going on, and keeps its failure. Resolves to whether it ran
   * to its end without answering false.
   */
  run: (operation: () => Promise<boolean | void>) => Promise<boolean>;
  /**
   * Runs a read as `run` does, keeping the failure shown before it: the plan waits for it, but
   * nothing is left to save while it runs.
   */
  read: (operation: () => Promise<void>) => Promise<void>;
  /**
   * Runs `operation` as `run` does, but rejects with its failure for the caller to show, keeping
   * none. Resolves to what it returned, or to nothing when a run was going on. `marks` are the
   * reads it changed: they are read again before it answers.
   */
  attempt: <Result>(operation: () => Promise<Result>, marks?: readonly QueryKey[]) => Promise<Result | undefined>;
  /** Sends a save with its request id, the same for each try of `key` until it succeeds or is refused. */
  request: <Result>(key: string, send: (id: string) => Promise<Result>) => Promise<Result>;
};

const name = 'plan draft';

/** The requests of the plan of one draft. */
export function usePlanRunner(): PlanRunner {
  const client = useQueryClient();
  const [failure, setFailure] = useState<DataError>();
  const [reading, setReading] = useState(false);
  const runs = useSave<PlanRun, boolean>({
    name,
    save: async ({ operation, read = false }) => {
      // A read follows a change, whose failure (rows that could not be saved) stays shown.
      if (!read) setFailure(undefined);
      setReading(read);
      return (await operation()) !== false;
    },
    marks: (_, run) => run.marks ?? [],
  });

  async function run(operation: () => Promise<boolean | void>) {
    const outcome = await runs.run({ operation });
    if (outcome.status === 'failed') setFailure(outcome.failure);
    return outcome.status === 'saved' && outcome.result;
  }

  async function read(operation: () => Promise<void>) {
    const outcome = await runs.run({ operation, read: true });
    if (outcome.status === 'busy') return;
    setReading(false);
    if (outcome.status === 'failed') setFailure(outcome.failure);
  }

  async function attempt<Result>(operation: () => Promise<Result>, marks?: readonly QueryKey[]) {
    const answer: { result?: Result } = {};
    const outcome = await runs.run({
      operation: async () => {
        answer.result = await operation();
      },
      marks,
    });
    if (outcome.status === 'failed') throw outcome.failure;
    return answer.result;
  }

  return {
    busy: runs.pending,
    reading: runs.pending && reading,
    failure,
    fail: (problem) => setFailure(toDataError(problem)),
    clearFailure: () => setFailure(undefined),
    run,
    read,
    attempt,
    request: (key, send) => sendWithKeptIds(client, { name, key, count: 1 }, ([id]) => send(id)),
  };
}
