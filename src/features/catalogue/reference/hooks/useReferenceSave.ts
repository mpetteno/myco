/*
 * Saves the reference form: checks the seedbed limits of care guidance, stages a cultivar's new
 * photo, saves the row (a calendar entry with its windows) and keeps the saved row, so the next
 * save updates it at its new version.
 */

import { useState } from 'react';
import type { FormEvent } from 'react';

import { validSeedbedGrowingDays, validSeedbedSurvival } from '@/domain/catalogue/referenceModel';
import type { Field, ReferenceRow, ReferenceTable } from '@/domain/catalogue/referenceModel';
import { catalogueErrorMessage } from '@/features/catalogue/api/catalogueErrors';
import { stageCataloguePhoto } from '@/features/catalogue/photos/api/cataloguePhotoRepository';
import { saveReference } from '@/features/catalogue/reference/api/referenceRepository';
import type { ReferenceDraft } from '@/features/catalogue/reference/hooks/useReferenceDraft';
import { referencePayload } from '@/features/catalogue/reference/utils/referenceFormValues';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { photoError } from '@/shared/photos/photoStorage';
import type { PhotoDraft } from '@/shared/photos/usePhotoDraft';

export type ReferenceSaveOptions = {
  readonly table: ReferenceTable;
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
  const { t } = useI18n();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [savedEntry, setSavedEntry] = useState(current);
  const [message, setMessage] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || photo.blocked) return;
    const invalid = seedbedProblem(table, draft.values);
    if (invalid) {
      setError(t(invalid));
      return;
    }
    setPending(true);
    setError('');
    try {
      const payload = referencePayload(fields, draft.values);
      if (table === 'plant_cultivars' && photo.dirty) payload.photo_path = await photo.resolve(stageCataloguePhoto);
      const saved = await saveReference(table, payload, savedEntry, draft.windows);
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

function seedbedProblem(
  table: ReferenceTable,
  values: Record<string, string>,
): 'planning.seedbedGrowingDaysInvalid' | 'planning.seedbedSurvivalInvalid' | undefined {
  if (table !== 'plant_guidance') return undefined;
  if (!validSeedbedGrowingDays(values)) return 'planning.seedbedGrowingDaysInvalid';
  if (!validSeedbedSurvival(values)) return 'planning.seedbedSurvivalInvalid';
  return undefined;
}
