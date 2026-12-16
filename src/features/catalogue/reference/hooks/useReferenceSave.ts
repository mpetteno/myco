/*
 * Saves the reference form: stages a cultivar's new photo, saves the row and keeps the saved row,
 * so the next save updates it at its new version.
 */

import { useState } from 'react';
import type { FormEvent } from 'react';

import type { Field, ReferenceRow } from '@/domain/catalogue/referenceModel';
import { catalogueErrorMessage } from '@/features/catalogue/api/catalogueErrors';
import { stageCataloguePhoto } from '@/features/catalogue/photos/api/cataloguePhotoRepository';
import { saveReference } from '@/features/catalogue/reference/api/referenceRepository';
import type { ReferenceDraft } from '@/features/catalogue/reference/hooks/useReferenceDraft';
import { referencePayload } from '@/features/catalogue/reference/utils/referenceFormValues';
import type { SharedReferenceTable } from '@/features/catalogue/reference/utils/referenceSections';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { photoError } from '@/shared/photos/photoStorage';
import type { PhotoDraft } from '@/shared/photos/usePhotoDraft';

export type ReferenceSaveOptions = {
  readonly table: SharedReferenceTable;
  readonly fields: readonly Field[];
  readonly draft: ReferenceDraft;
  readonly photo: PhotoDraft;
  /** The entry being edited, if it was saved before. */
  readonly current?: ReferenceRow;
  readonly onSaved: (row: ReferenceRow) => void;
};

export type ReferenceSave = {
  readonly pending: boolean;
  readonly error: string;
  /** The entry as last saved; the next save updates it. */
  readonly savedEntry?: ReferenceRow;
  readonly message: string;
  readonly clearMessage: () => void;
  /** Saves the form; true once saved. */
  readonly submit: (event: FormEvent<HTMLFormElement>) => Promise<boolean | undefined>;
};

/** The save of the reference form and what it reports. */
export function useReferenceSave({
  table,
  fields,
  draft,
  photo,
  current,
  onSaved,
}: ReferenceSaveOptions): ReferenceSave {
  // The React Compiler cannot compile this: a `try` with `finally`.
  'use no memo';
  const { t } = useI18n();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [savedEntry, setSavedEntry] = useState(current);
  const [message, setMessage] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || photo.blocked) return;
    setPending(true);
    setError('');
    try {
      const payload = referencePayload(fields, draft.values);
      if (table === 'plant_cultivars' && photo.dirty) payload.photo_path = await photo.resolve(stageCataloguePhoto);
      const saved = await saveReference(table, payload, savedEntry);
      photo.change();
      setSavedEntry(saved);
      draft.markSaved();
      setMessage(t('translation.catalogueSaved'));
      onSaved(saved);
      return true;
    } catch (e) {
      const imageError = photoError(e);
      setError(imageError ? t(imageError) : catalogueErrorMessage(e, t));
    } finally {
      setPending(false);
    }
  }
  return { pending, error, savedEntry, message, clearMessage: () => setMessage(''), submit };
}
