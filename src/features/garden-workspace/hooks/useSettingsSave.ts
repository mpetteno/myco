/*
 * One save at a time for the garden settings: the pending flag the workspace also hears,
 * the translated error, and closing the panel once a save or a delete is done, if it is still open.
 */

import { useEffect, useRef, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';

import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import { timelineError } from '@/features/actual-state/api/timelineErrors';
import type { GardenSettingsOptions } from '@/features/garden-workspace/types/gardenSettings';
import { storageErrorText } from '@/shared/errors/gardenErrors';
import { useI18n } from '@/shared/i18n/I18nProvider';

/** Who hears the panel: the garden it saves to, how it closes, and who follows its pending flag. */
export type SettingsSaveScope = {
  readonly settings: GardenSettingsOptions | undefined;
  readonly onClose: () => void;
  readonly onPendingChange?: (pending: boolean) => void;
};

/** The state of a settings save and the ways to run one. */
export type SettingsSave = {
  readonly pending: boolean;
  readonly error: string;
  readonly setError: Dispatch<SetStateAction<string>>;
  readonly changePending: (value: boolean) => void;
  readonly save: (action: () => Promise<SavedGarden>) => Promise<void>;
  /** Closes the panel unless it has already gone, as after a garden is deleted. */
  readonly closeIfOpen: () => void;
};

export function useSettingsSave({ settings, onClose, onPendingChange }: SettingsSaveScope): SettingsSave {
  // The React Compiler cannot compile this: a `try` with `finally`.
  'use no memo';
  const { t } = useI18n();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  function changePending(value: boolean) {
    setPending(value);
    onPendingChange?.(value);
  }

  async function save(action: () => Promise<SavedGarden>) {
    if (pending) return;
    changePending(true);
    setError('');
    try {
      settings?.onSaved(await action());
      if (mounted.current) onClose();
    } catch (problem) {
      const failure = timelineError(problem);
      setError(storageErrorText(failure, t));
    } finally {
      changePending(false);
    }
  }

  function closeIfOpen() {
    if (mounted.current) onClose();
  }

  return { pending, error, setError, changePending, save, closeIfOpen };
}
