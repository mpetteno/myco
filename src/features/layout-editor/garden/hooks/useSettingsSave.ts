/*
 * One save at a time for the garden settings: the pending flag the workspace also hears,
 * the translated error, and closing the panel once a save or a delete is done, if it is still open.
 */

import { useEffect, useRef, useState } from 'react';

import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import type { GardenSettingsOptions } from '@/features/layout-editor/garden/types/gardenSettings';
import { errorText } from '@/shared/errors/dataError';
import { useSave } from '@/shared/hooks/useSave';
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
  readonly clearError: () => void;
  /** For Delete garden and Leave garden, which run in their own dialog and say here when they start and end. */
  readonly changePending: (value: boolean) => void;
  /** Saves, then closes the panel. Answers whether it saved, as a form's leave prompt asks. */
  readonly save: (action: () => Promise<SavedGarden>) => Promise<boolean>;
  /** Closes the panel unless it has already gone, as after a garden is deleted. */
  readonly closeIfOpen: () => void;
};

export function useSettingsSave({ settings, onClose, onPendingChange }: SettingsSaveScope): SettingsSave {
  const { t } = useI18n();
  const [answering, setAnswering] = useState(false);
  const saving = useSave<() => Promise<SavedGarden>, void>({
    save: async (action) => settings?.onSaved(await action()),
  });
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  function changePending(value: boolean) {
    setAnswering(value);
    onPendingChange?.(value);
  }

  function closeIfOpen() {
    if (mounted.current) onClose();
  }

  async function save(action: () => Promise<SavedGarden>): Promise<boolean> {
    onPendingChange?.(true);
    const outcome = await saving.run(action);
    // The save that is running says when it ends.
    if (outcome.status === 'busy') return false;
    onPendingChange?.(false);
    if (outcome.status === 'failed') return false;
    closeIfOpen();
    return true;
  }

  return {
    pending: saving.pending || answering,
    error: saving.failure ? errorText(saving.failure, t) : '',
    clearError: saving.clear,
    changePending,
    save,
    closeIfOpen,
  };
}
