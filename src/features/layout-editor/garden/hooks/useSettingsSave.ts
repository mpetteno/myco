/*
 * One save at a time for the garden settings, held by the screen that draws the panel: its
 * pending flag holds that screen back, while a save runs and while a delete or a leave its own
 * dialog asked for runs. A failure shows in the panel it came to until the panel
 * closes (one that comes after the panel closed is not kept), and the panel closes once a save or
 * a delete is done, if it is still open.
 */

import { useEffect, useRef, useState } from 'react';

import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import type { GardenLocation } from '@/domain/gardens/gardenLocation';
import { saveGardenLocation, saveGardenName } from '@/features/gardens/api/gardenRepository';
import type { GardenSettingsOptions } from '@/features/layout-editor/garden/types/gardenSettings';
import { errorText } from '@/shared/errors/dataError';
import type { DataError } from '@/shared/errors/dataError';
import { useChanged } from '@/shared/hooks/useChanged';
import { useLatest } from '@/shared/hooks/useLatest';
import { useSave } from '@/shared/hooks/useSave';
import { useI18n } from '@/shared/i18n/I18nProvider';

/** The garden the panel saves to, whether the panel is open, and how it closes. */
export type SettingsSaveScope = {
  readonly settings: GardenSettingsOptions | undefined;
  /** The panel is open. Once it closes, a failed save's message goes. */
  readonly open: boolean;
  readonly onClose: () => void;
};

/** The state of a settings save and the ways to run one. */
export type SettingsSave = {
  readonly pending: boolean;
  readonly error: string;
  readonly clearError: () => void;
  /** Runs Delete garden, its Reload, Leave garden or Export garden, which each say how they ended, holding the screen meanwhile. */
  readonly hold: (action: () => Promise<void>) => Promise<void>;
  /** Saves the name, then closes the panel. Answers whether it saved, as a form's leave prompt asks. */
  readonly saveName: (garden: SavedGarden, name: string) => Promise<boolean>;
  /** Saves the location, then closes the panel. Answers whether it saved. */
  readonly saveLocation: (garden: SavedGarden, location: GardenLocation) => Promise<boolean>;
  /** Closes the panel unless it has already gone, as after a garden is deleted. */
  readonly closeIfOpen: () => void;
};

export function useSettingsSave({ settings, open, onClose }: SettingsSaveScope): SettingsSave {
  const { t } = useI18n();
  const [failure, setFailure] = useState<DataError>();
  const saving = useSave<() => Promise<SavedGarden>, void>({
    name: 'garden settings',
    save: async (action) => settings?.onSaved(await action()),
  });
  // Delete garden, its Reload and Leave garden, which their own dialog asks for and words, and Export garden.
  const answering = useSave<() => Promise<void>, void>({
    name: 'garden settings dialog',
    key: () => 'dialog',
    save: (action) => action(),
  });
  const mounted = useRef(true);
  const panelOpen = useLatest(open);
  if (useChanged([open]) && !open && failure) setFailure(undefined);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  function closeIfOpen() {
    if (mounted.current) onClose();
  }

  async function hold(action: () => Promise<void>) {
    const outcome = await answering.run(action);
    // Whoever asked says why it failed.
    if (outcome.status === 'failed') throw outcome.failure;
  }

  async function save(action: () => Promise<SavedGarden>): Promise<boolean> {
    setFailure(undefined);
    const outcome = await saving.run(action);
    if (outcome.status === 'busy') return false;
    if (outcome.status === 'failed') {
      if (mounted.current && panelOpen.current) setFailure(outcome.failure);
      return false;
    }
    closeIfOpen();
    return true;
  }

  return {
    pending: saving.pending || answering.pending,
    error: failure ? errorText(failure, t) : '',
    clearError: () => setFailure(undefined),
    hold,
    saveName: (garden, name) => save(() => saveGardenName(garden, name)),
    saveLocation: (garden, location) => save(() => saveGardenLocation(garden, location)),
    closeIfOpen,
  };
}
