/*
 * Loads data again for each new key and keeps the last answer of the same scope on screen while
 * the next one runs and after it fails, so a refresh never empties what is shown. It reports
 * loading only before the first answer of a scope (a user or a garden), and an error only while
 * that scope has nothing to show. A late answer for an earlier scope or key is dropped.
 */

import { useEffect, useState } from 'react';

import { useLatest } from './useLatest';

type Loaded<T> = { readonly scope: string; readonly data?: T; readonly failed: boolean };

/** What a load shows: the last good data of the scope, and whether it is still to come or failed. */
export type LastGoodLoad<T> = { readonly data: T | undefined; readonly loading: boolean; readonly error: boolean };

/** Loads with `load` while `scope` is set, again whenever `key` changes. */
export function useLastGoodLoad<T>(scope: string | undefined, key: string, load: () => Promise<T>): LastGoodLoad<T> {
  const [state, setState] = useState<Loaded<T>>();
  const latest = useLatest(load);
  useEffect(() => {
    if (scope === undefined) return;
    let alive = true;
    latest.current().then(
      (data) => {
        if (alive) setState({ scope, data, failed: false });
      },
      () => {
        if (alive)
          setState((previous) => ({
            scope,
            data: previous?.scope === scope ? previous.data : undefined,
            failed: true,
          }));
      },
    );
    return () => {
      alive = false;
    };
  }, [scope, key, latest]);
  const current = scope !== undefined && state?.scope === scope ? state : undefined;
  return {
    data: current?.data,
    loading: scope !== undefined && !current,
    error: !!current?.failed && current.data === undefined,
  };
}
