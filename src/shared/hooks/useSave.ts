/*
 * One way to save. A screen's save runs through useSave: one run at a time, the request ids of
 * a call kept until it succeeds, so that a retry is the same request to the server, the failure
 * held as a value for the screen to word, and the reads the save changed read again before it
 * answers. A press that comes while a save runs is answered "busy", which is not a success.
 * See docs/code-style.md, "State".
 */

import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { QueryKey } from '@tanstack/react-query';
import { useRef } from 'react';

import { toDataError } from '@/shared/errors/dataError';
import type { DataError } from '@/shared/errors/dataError';

/** How a run ended: saved with what the save returned, failed, or refused because a save was running. */
export type SaveOutcome<Result> =
  | { readonly status: 'saved'; readonly result: Result }
  | { readonly status: 'failed'; readonly failure: DataError }
  | { readonly status: 'busy' };

export type SaveOptions<Input, Result> = {
  /** Sends the save. `ids` holds as many request ids as `requestIds` asks for. */
  readonly save: (input: Input, ids: readonly string[]) => Promise<Result>;
  /** How many request ids one call needs: none unless given. */
  readonly requestIds?: number;
  /**
   * Names what is sent: a run under the same key as one that failed is the same request and
   * takes its ids again. Without it, the key is the input as JSON.
   */
  readonly key?: (input: Input) => string;
  /** The reads a success changed: they are marked out of date, and the run answers once those on screen were read again. */
  readonly marks?: (result: Result, input: Input) => readonly QueryKey[];
};

export type Save<Input, Result> = {
  /** Runs the save, unless one is running. Never rejects. */
  readonly run: (input: Input) => Promise<SaveOutcome<Result>>;
  /** A save runs, or the reads it changed are being read again. */
  readonly pending: boolean;
  /** Why the last run failed; gone when the next run starts. */
  readonly failure: DataError | undefined;
  /** Forgets the failure. */
  readonly clear: () => void;
};

const busy = { status: 'busy' } as const;

const noIds: readonly string[] = [];

/** The save of a screen: see the top of this file. */
export function useSave<Input, Result>({
  save,
  requestIds = 0,
  key = asJson,
  marks,
}: SaveOptions<Input, Result>): Save<Input, Result> {
  const client = useQueryClient();
  // A ref, not the pending state: two presses in one tick both see the state of the last render.
  const running = useRef(false);
  // The ids of each request not yet answered with a success, by its key.
  const kept = useRef(new Map<string, readonly string[]>());
  const mutation = useMutation<Result, DataError, Input>({
    mutationFn: async (input) => {
      const result = await sent(input).catch((problem: unknown) => {
        throw toDataError(problem);
      });
      if (marks) await Promise.all(marks(result, input).map((queryKey) => client.invalidateQueries({ queryKey })));
      return result;
    },
  });
  async function sent(input: Input): Promise<Result> {
    if (!requestIds) return save(input, noIds);
    const name = key(input);
    const ids = kept.current.get(name) ?? Array.from({ length: requestIds }, () => crypto.randomUUID());
    kept.current.set(name, ids);
    const result = await save(input, ids);
    kept.current.delete(name);
    return result;
  }
  async function run(input: Input): Promise<SaveOutcome<Result>> {
    if (running.current) return busy;
    running.current = true;
    const outcome = await mutation.mutateAsync(input).then(
      (result): SaveOutcome<Result> => ({ status: 'saved', result }),
      (failure: DataError): SaveOutcome<Result> => ({ status: 'failed', failure }),
    );
    running.current = false;
    return outcome;
  }
  return { run, pending: mutation.isPending, failure: mutation.error ?? undefined, clear: mutation.reset };
}

function asJson(input: unknown): string {
  return JSON.stringify(input) ?? '';
}
