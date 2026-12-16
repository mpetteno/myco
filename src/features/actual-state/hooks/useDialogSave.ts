/*
 * The save of the timeline dialog: one at a time, with the fields disabled while it runs and
 * a failed save shown as a translated storage error.
 */

import { useRef, useState } from 'react';

import { timelineError } from '@/features/actual-state/api/timelineErrors';
import { storageErrorText } from '@/shared/errors/gardenErrors';
import { useI18n } from '@/shared/i18n/I18nProvider';

export type DialogSave = {
  readonly pending: boolean;
  readonly error: string;
  readonly setError: (error: string) => void;
  /** Whether a save is running, read in a handler to ignore a second submit. */
  readonly running: () => boolean;
  /** Runs `save`; true once it has saved. */
  readonly send: (save: () => Promise<void>) => Promise<boolean>;
};

/** Runs the dialog's save and holds its error. */
export function useDialogSave(): DialogSave {
  // The React Compiler cannot compile this: a `try` with `finally`.
  'use no memo';
  const { t } = useI18n();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const submitting = useRef(false);

  async function send(save: () => Promise<void>) {
    submitting.current = true;
    setPending(true);
    setError('');
    try {
      await save();
      return true;
    } catch (problem) {
      const failure = timelineError(problem);
      setError(storageErrorText(failure, t));
      return false;
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }

  return { pending, error, setError, running: () => submitting.current, send };
}
