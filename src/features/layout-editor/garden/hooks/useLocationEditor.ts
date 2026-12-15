/*
 * The garden location sheet: open or closed, the save in progress and its error. A location is
 * saved only after the queued layout changes have saved; the saved garden is then adopted.
 */

import { useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';

import type { GardenLocation } from '@/domain/gardens/gardenLocation';
import { saveGardenLocation } from '@/features/gardens/api/gardenRepository';
import type { GardenPersistence } from '@/features/layout-editor/garden/types/gardenEditorActions';
import { GardenStorageError, storageErrorText } from '@/shared/errors/gardenErrors';
import type { Translator } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';

/** The location sheet's state and its save. */
export type LocationEditor = {
  readonly open: boolean;
  readonly setOpen: Dispatch<SetStateAction<boolean>>;
  readonly error: string;
  readonly saving: boolean;
  readonly save: (location: GardenLocation) => void;
};

export function useLocationEditor(persistence: GardenPersistence): LocationEditor {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  function save(location: GardenLocation) {
    if (saving) return;
    setSaving(true);
    setError('');
    void (async () => {
      try {
        const failure = await persistence.beforeLeaving();
        if (failure) throw new GardenStorageError(failure);
        const updated = await saveGardenLocation(persistence.getCurrent(), location);
        persistence.adopt(updated);
        setOpen(false);
      } catch (problem) {
        setError(locationErrorText(problem, t));
      } finally {
        setSaving(false);
      }
    })();
  }
  return { open, setOpen, error, saving, save };
}

function locationErrorText(problem: unknown, t: Translator): string {
  if (problem instanceof GardenStorageError) return storageErrorText(problem, t);
  if (problem instanceof Error) return problem.message;
  return t('location.failed');
}
