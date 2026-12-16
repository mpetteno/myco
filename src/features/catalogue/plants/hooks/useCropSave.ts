/*
 * Saves the crop editor in one call and loads the catalogue again, so the form shows what was
 * saved. A save that worked but could not be reloaded asks for a refresh before anything else.
 */

import { useRef, useState } from 'react';
import type { FormEvent } from 'react';

import { validSeedbedGrowingDays, validSeedbedSurvival } from '@/domain/catalogue/referenceModel';
import { catalogueErrorMessage } from '@/features/catalogue/api/catalogueErrors';
import { stageCataloguePhoto } from '@/features/catalogue/photos/api/cataloguePhotoRepository';
import { saveCropEditor } from '@/features/catalogue/plants/api/cropEditorRepository';
import type { CropEditorScope } from '@/features/catalogue/plants/types/cropEditorScope';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { photoError } from '@/shared/photos/photoStorage';
import type { PhotoDraft } from '@/shared/photos/usePhotoDraft';

/** What a save needs: the editor, its photo, whether anything changed, and how to reload. */
export type CropSaveSource = {
  readonly scope?: CropEditorScope;
  readonly photo: PhotoDraft;
  readonly dirty: boolean;
  readonly refresh: () => Promise<void>;
};

export type CropSave = {
  readonly pending: boolean;
  readonly error: string;
  readonly message: string;
  readonly needsRefresh: boolean;
  /** Resolves true once the save and the reload both worked. */
  readonly submit: (event: FormEvent<HTMLFormElement>) => Promise<boolean | undefined>;
  readonly reloadSaved: () => Promise<void>;
  readonly clearMessage: () => void;
  readonly clearFeedback: () => void;
};

/** The crop editor's save and the state around it. */
export function useCropSave({ scope, photo, dirty, refresh }: CropSaveSource): CropSave {
  // The React Compiler cannot compile this: a `try` with `finally`.
  'use no memo';
  const { t } = useI18n();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [needsRefresh, setNeedsRefresh] = useState(false);
  const busy = useRef(false);
  async function refreshSaved() {
    try {
      await refresh();
      photo.change();
      setNeedsRefresh(false);
      setError('');
      setMessage(t('catalogue.savedAll'));
      return true;
    } catch {
      setError(t('translation.savedRefreshFailed'));
      return false;
    }
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!scope || busy.current || !scope.admin || !dirty || needsRefresh || photo.blocked) return;
    const invalid = invalidCare(scope);
    if (invalid) {
      setError(t(invalid));
      return;
    }
    busy.current = true;
    setPending(true);
    setError('');
    setMessage('');
    try {
      const { cropId, cultivarId, owner, crop, draft, initial } = scope;
      const photoPath = cultivarId ? await photo.resolve(stageCataloguePhoto) : undefined;
      await saveCropEditor(
        { cropId, cultivarId, version: owner.version, cropVersion: crop.version },
        { draft, initial },
        photoPath,
      );
      setNeedsRefresh(true);
      return await refreshSaved();
    } catch (problem) {
      const imageError = photoError(problem);
      setError(imageError ? t(imageError) : catalogueErrorMessage(problem, t));
    } finally {
      busy.current = false;
      setPending(false);
    }
  }
  return {
    pending,
    error,
    message,
    needsRefresh,
    submit,
    reloadSaved: async () => {
      setPending(true);
      await refreshSaved();
      setPending(false);
    },
    clearMessage: () => setMessage(''),
    clearFeedback: () => {
      setError('');
      setMessage('');
    },
  };
}

// The message for care guidance that cannot be saved, checked in the order the form shows it.
function invalidCare({ care }: CropEditorScope) {
  if (!validSeedbedGrowingDays(care.values)) return 'planning.seedbedGrowingDaysInvalid' as const;
  if (!validSeedbedSurvival(care.values)) return 'planning.seedbedSurvivalInvalid' as const;
  return undefined;
}
