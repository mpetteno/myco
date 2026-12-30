/*
 * The areas of the bed being edited whose plants stay where they are while areas are resized.
 * It belongs to the open editor and is not saved. See docs/planting.md, "Locking the plants of
 * an area".
 */

import { useState } from 'react';

/** The areas with locked plants, by id, and the way to lock or free those of one. */
export type LockedPlants = {
  readonly lockedPlants: ReadonlySet<string>;
  readonly lockPlants: (id: string, locked: boolean) => void;
};

export function useLockedPlants(): LockedPlants {
  const [lockedPlants, setLockedPlants] = useState<ReadonlySet<string>>(new Set());
  return {
    lockedPlants,
    lockPlants: (id, locked) =>
      setLockedPlants((known) => new Set(locked ? [...known, id] : [...known].filter((other) => other !== id))),
  };
}
