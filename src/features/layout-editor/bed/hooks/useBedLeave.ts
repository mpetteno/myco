/*
 * Leaving the bed editor for the garden: what has to finish first, run as one save at a time,
 * and the question asked when the plan is not saved. See docs/areas.md, "Editor".
 */

import { useState } from 'react';

import type { DataError } from '@/shared/errors/dataError';
import { useSave } from '@/shared/hooks/useSave';

/** What leaving waits for, where it goes, and where it reports a failure. */
export type BedLeaveOptions = {
  readonly beforeLeaving: () => Promise<DataError | null>;
  readonly onBack: () => void;
  /** Shows why leaving failed. */
  readonly showError: (failure: DataError) => void;
};

/** Whether the editor is leaving, whether it asks first, and the way back. */
export type BedLeaveState = {
  readonly leaving: boolean;
  readonly confirmLeave: boolean;
  /** Asks whether to discard the unsaved plan before going back. */
  readonly askFirst: () => void;
  /** Closes the question. */
  readonly dismissPrompt: () => void;
  /** Goes back once beforeLeaving succeeds; a second call while it runs does nothing. */
  readonly returnToGarden: () => Promise<void>;
};

/** Goes back to the garden once beforeLeaving reports no problem, or shows the problem. */
export function useBedLeave({ beforeLeaving, onBack, showError }: BedLeaveOptions): BedLeaveState {
  const [confirmLeave, setConfirmLeave] = useState(false);
  const leave = useSave({ name: 'bed-leave', save: () => beforeLeaving() });
  async function returnToGarden() {
    const outcome = await leave.run(undefined);
    if (outcome.status === 'failed') showError(outcome.failure);
    else if (outcome.status === 'saved' && outcome.result) showError(outcome.result);
    else if (outcome.status === 'saved') onBack();
  }

  return {
    leaving: leave.pending,
    confirmLeave,
    askFirst: () => setConfirmLeave(true),
    dismissPrompt: () => setConfirmLeave(false),
    returnToGarden,
  };
}
