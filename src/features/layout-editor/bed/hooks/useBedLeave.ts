/*
 * Leaving the bed editor for the garden: what has to finish first, and the prompt shown when the
 * plan is not saved. See docs/areas.md, "Editor".
 */

import { useRef, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';

import { gardenStorageError, storageErrorText } from '@/shared/errors/gardenErrors';
import { useI18n } from '@/shared/i18n/I18nProvider';

/** What leaving waits for, where it goes, and where it reports a failure. */
export type BedLeaveOptions = {
  readonly beforeLeaving: () => Promise<string | null>;
  readonly onBack: () => void;
  readonly setError: Dispatch<SetStateAction<string>>;
};

/** Whether the editor is leaving, whether it asks first, and the way back. */
export type BedLeave = {
  readonly leaving: boolean;
  readonly confirmLeave: boolean;
  readonly setConfirmLeave: Dispatch<SetStateAction<boolean>>;
  /** Goes back once beforeLeaving succeeds; a second call while it runs does nothing. */
  readonly returnToGarden: () => Promise<void>;
};

/** Goes back to the garden once beforeLeaving reports no problem, or shows the problem. */
export function useBedLeave({ beforeLeaving, onBack, setError }: BedLeaveOptions): BedLeave {
  // The React Compiler cannot compile this: a `try` with `finally`.
  'use no memo';
  const { t } = useI18n();
  const [confirmLeave, setConfirmLeave] = useState(false),
    [leaving, setLeaving] = useState(false);
  const busy = useRef(false);
  async function returnToGarden() {
    if (busy.current) return;
    busy.current = true;
    setLeaving(true);
    try {
      const problem = await beforeLeaving();
      if (problem) setError(problem);
      else onBack();
    } catch (problem) {
      setError(storageErrorText(gardenStorageError(problem), t));
    } finally {
      busy.current = false;
      setLeaving(false);
    }
  }

  return { leaving, confirmLeave, setConfirmLeave, returnToGarden };
}
