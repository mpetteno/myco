/*
 * A bed's new name as a form saves it, in the name's own dialog and in the bed's settings: one
 * save at a time under one name, so both send the same request for the same rename, the failure
 * held for the form to word, and whether someone else changed the garden since it was read.
 * See docs/actual-state.md, "Rename a bed".
 */

import type { BedRename } from '@/domain/gardens/bedRename';
import type { SaveBedName } from '@/features/layout-editor/garden/types/bedNames';
import type { DataError } from '@/shared/errors/dataError';
import { useSave } from '@/shared/hooks/useSave';

/** The save of a bed's new name. */
export type BedRenameSave = {
  /** Saves the rename; none means the bed has the name already. Answers whether the bed has its name now. */
  readonly save: (rename: BedRename | undefined) => Promise<boolean>;
  readonly pending: boolean;
  /** Why the last save failed; gone when the next one starts. */
  readonly failure: DataError | undefined;
  /** Someone else changed the garden: it is read again before the name can be saved. */
  readonly conflict: boolean;
  /** Forgets the failure. */
  readonly clear: () => void;
};

/** Saves a bed's new name through `save`; without it, as for a bed whose name is saved with its size, nothing is sent. */
export function useBedRename(save: SaveBedName | undefined): BedRenameSave {
  const { run, pending, failure, clear } = useSave({
    name: 'bed-name',
    save: async (rename: BedRename) => save?.(rename),
  });
  return {
    save: async (rename) => !rename || (await run(rename)).status === 'saved',
    pending,
    failure,
    conflict: failure?.kind === 'conflict',
    clear,
  };
}
