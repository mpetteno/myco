/*
 * Saving a catalogue entry form: one save at a time, the pending flag, the error and the
 * saved message the form shows, until the next change or save.
 */

import { useRef, useState } from 'react';

import { catalogueErrorMessage } from '@/features/catalogue/api/catalogueErrors';
import { useI18n } from '@/shared/i18n/I18nProvider';

export type EntrySave = {
  readonly pending: boolean;
  readonly error: string;
  readonly message: string;
  readonly busy: () => boolean;
  readonly fail: (error: string) => void;
  /** Drops the saved message; the form calls it on every change. */
  readonly clearMessage: () => void;
  readonly run: (save: () => Promise<void>) => Promise<true | undefined>;
};

/** Runs a save and reports it; run resolves to true when the save succeeded, as useFormLeave expects. */
export function useEntrySave(): EntrySave {
  // The React Compiler cannot compile this: a `try` with `finally`.
  'use no memo';
  const { t } = useI18n();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const busy = useRef(false);
  async function run(save: () => Promise<void>): Promise<true | undefined> {
    busy.current = true;
    setPending(true);
    setError('');
    setMessage('');
    try {
      await save();
      setMessage(t('translation.catalogueSaved'));
      return true;
    } catch (problem) {
      setError(catalogueErrorMessage(problem, t));
    } finally {
      busy.current = false;
      setPending(false);
    }
  }
  return {
    pending,
    error,
    message,
    busy: () => busy.current,
    fail: setError,
    clearMessage: () => setMessage(''),
    run,
  };
}
