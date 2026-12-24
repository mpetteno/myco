/*
 * The read of the day Actual state shows. Reads may overlap: only the newest one's answer, or
 * its failure, is handed on, and while it runs the day says it is reading. Something shown in
 * place of the read, or the workspace closing, drops the answer of one still running. A save
 * marks where the reads stand when it starts, and asks later whether the day moved on since.
 */

import { useEffect, useRef, useState } from 'react';

import { createNewestOnly } from '@/features/garden-workspace/utils/newestOnly';

/** What the rest of the workspace reads of the day's read. */
export type DayRead = {
  /** The newest read of the day is running. */
  reading: boolean;
  /** Where the day's reads stand, for `movedSince`. */
  mark: () => number;
  /** A read of the day started, or something was shown in its place, since `mark` was taken. */
  movedSince: (mark: number) => boolean;
};

/** The day's read, as the moves of Actual state run it. */
export type DayReadRunner = DayRead & {
  /** Runs a read of the day: its answer reaches `answered`, its failure `failed`, only while it is the newest. */
  run: <Value>(
    operation: () => Promise<Value>,
    answered: (value: Value) => void,
    failed: (problem: unknown) => void,
  ) => Promise<void>;
  /** Something is shown in place of the day's read: the answer of one still running is dropped. */
  replace: () => void;
};

/** The day's read of the workspace of one garden; `isAlive` says the workspace is still open. */
export function useDayRead(gardenId: string, isAlive: () => boolean): DayReadRunner {
  const [reading, setReading] = useState(false);
  const reads = useRef(createNewestOnly());

  // The count lives as long as the workspace: when its garden goes, the answers still to come are dropped.
  useEffect(() => reads.current.drop, [gardenId]);

  async function run<Value>(
    operation: () => Promise<Value>,
    answered: (value: Value) => void,
    failed: (problem: unknown) => void,
  ) {
    const stillNewest = reads.current.start();
    const newest = () => isAlive() && stillNewest();
    setReading(true);
    try {
      const value = await operation();
      if (newest()) answered(value);
    } catch (problem) {
      if (newest()) failed(problem);
    }
    if (newest()) setReading(false);
  }

  function replace() {
    reads.current.drop();
    setReading(false);
  }

  return {
    reading,
    mark: () => reads.current.mark(),
    movedSince: (mark) => reads.current.movedSince(mark),
    run,
    replace,
  };
}
