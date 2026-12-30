/*
 * "Newest only": of several runs of the same read, only the newest one's answer counts. A run
 * that starts makes every earlier one old, and so does something shown in their place. Whoever
 * starts another kind of work marks where the runs stand, and asks later whether they moved on.
 * The workspace keeps one for the refresh, one for the following of new work and one for the
 * read of the day (useWorkspaceRefresh.ts, useDayRead.ts).
 */

export type NewestOnly = {
  /** A run starts, and is the newest from now on: what it gets back says whether it still is. */
  readonly start: () => () => boolean;
  /** Something takes the place of the runs, or their screen closes: none started so far is the newest. */
  readonly drop: () => void;
  /** Where the runs stand, for `movedSince`. */
  readonly mark: () => number;
  /** A run started, or the runs were dropped, since `mark` was taken. */
  readonly movedSince: (mark: number) => boolean;
};

/** A count of runs that tells the newest from the older ones. */
export function createNewestOnly(): NewestOnly {
  let latest = 0;
  return {
    start: () => {
      const run = ++latest;
      return () => run === latest;
    },
    drop: () => {
      latest++;
    },
    mark: () => latest,
    movedSince: (mark) => mark !== latest,
  };
}
