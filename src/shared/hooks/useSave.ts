/*
 * One way to save. A screen's save runs through useSave: one run at a time, the request ids of
 * a call kept until it succeeds, so that a retry is the same request to the server, the failure
 * held as a value for the screen to word, and the reads the save changed read again before it
 * answers. A press that comes while a save runs is answered "busy", which is not a success.
 * The ids are kept with the person's store of loaded data, not with the screen: a form closed
 * after a lost answer and filled in again sends the same request, and signing out drops them.
 * A refusal, which wrote nothing, drops them too: the next run is a new request. See
 * docs/code-style.md, "State".
 */

import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { QueryClient, QueryKey } from '@tanstack/react-query';
import { useRef } from 'react';

import { mayHaveWritten, toDataError } from '@/shared/errors/dataError';
import type { DataError } from '@/shared/errors/dataError';

/** How a run ended: saved with what the save returned, failed, or refused because a save was running. */
export type SaveOutcome<Result> =
  | { readonly status: 'saved'; readonly result: Result }
  | { readonly status: 'failed'; readonly failure: DataError }
  | { readonly status: 'busy' };

export type SaveOptions<Input, Result> = {
  /** Names the save among the person's saves: its ids are kept under this name and the key. */
  readonly name: string;
  /** Sends the save. `ids` holds as many request ids as `requestIds` asks for. */
  readonly save: (input: Input, ids: readonly string[]) => Promise<Result>;
  /** How many request ids one call needs, or a count for each input: none unless given. */
  readonly requestIds?: number | ((input: Input) => number);
  /**
   * Names what is sent: a run under the same name and key as one that failed is the same
   * request and takes its ids again, from any screen. Without it, the key is the input as JSON.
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
  /** Drops the ids kept for `input`: its next run is a new request. */
  readonly forget: (input: Input) => void;
};

const busy = { status: 'busy' } as const;

const noIds: readonly string[] = [];

// The ids of each request that may have been written and was not answered with a success, by
// the save's name and its key, in each person's store: the app makes one store for each
// signed-in person.
const keptIds = new WeakMap<QueryClient, Map<string, readonly string[]>>();

/** The save of a screen: see the top of this file. */
export function useSave<Input, Result>({
  name,
  save,
  requestIds = 0,
  key = asJson,
  marks,
}: SaveOptions<Input, Result>): Save<Input, Result> {
  const client = useQueryClient();
  // A ref, not the pending state: two presses in one tick both see the state of the last render.
  const running = useRef(false);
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
    const count = typeof requestIds === 'function' ? requestIds(input) : requestIds;
    if (!count) return save(input, noIds);
    return sendWithKeptIds(client, { name, key: key(input), count }, (ids) => save(input, ids));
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
  function forget(input: Input) {
    keptIds.get(client)?.delete(requestOf(name, key(input)));
  }
  return { run, pending: mutation.isPending, failure: mutation.error ?? undefined, clear: mutation.reset, forget };
}

/**
 * Sends a request with the ids kept in the person's store `client` for `name` and `key`, made when
 * none are kept, by the rule of useSave: kept until it succeeds, dropped after a refusal. For the
 * saves inside a run of one useSave, each with a key made in the run, some only once it has read
 * what they change.
 */
export async function sendWithKeptIds<Result>(
  client: QueryClient,
  { name, key, count }: { name: string; key: string; count: number },
  send: (ids: readonly string[]) => Promise<Result>,
): Promise<Result> {
  const kept = keptIds.get(client) ?? new Map<string, readonly string[]>();
  keptIds.set(client, kept);
  const request = requestOf(name, key);
  const ids = kept.get(request) ?? Array.from({ length: count }, () => crypto.randomUUID());
  kept.set(request, ids);
  const result = await send(ids).catch((problem: unknown) => {
    const failure = toDataError(problem);
    // A refusal wrote nothing, so its ids can never be replayed: the next run is a new request.
    if (!mayHaveWritten(failure)) kept.delete(request);
    throw failure;
  });
  kept.delete(request);
  return result;
}

function requestOf(name: string, key: string): string {
  return JSON.stringify([name, key]);
}

function asJson(input: unknown): string {
  return JSON.stringify(input) ?? '';
}
