/*
 * Saves the reference form: stages a cultivar's new photo, saves the row, a new one under an id
 * this form keeps until it saves (useSave), so a press again after a lost answer writes over what
 * the first press wrote, and keeps the saved row, so the next save updates it at its new version.
 * What was typed over a translation is written once the row is saved. The catalogue is then read
 * again; a read that fails leaves the row saved, and the form says so.
 */

import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import type { FormEvent } from 'react';

import { catalogueEntities } from '@/domain/catalogue/catalogueTranslation';
import type { ReferenceField, ReferenceRow } from '@/domain/catalogue/referenceTables';
import { readCatalogueAgain } from '@/features/catalogue/api/queries';
import { saveTexts } from '@/features/catalogue/localization/utils/saveTexts';
import type { RowTexts, TextSave } from '@/features/catalogue/localization/utils/textEdits';
import { stageCataloguePhoto } from '@/features/catalogue/photos/api/cataloguePhotoRepository';
import { saveReference } from '@/features/catalogue/reference/api/referenceRepository';
import type { ReferenceDraft } from '@/features/catalogue/reference/hooks/useReferenceDraft';
import { referencePayload } from '@/features/catalogue/reference/utils/referenceFormValues';
import type { SharedReferenceTable } from '@/features/catalogue/reference/utils/referenceSections';
import { savedKey, saveWords } from '@/features/catalogue/utils/saveWords';
import { dataError } from '@/shared/errors/dataError';
import { useSave } from '@/shared/hooks/useSave';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import type { PhotoDraft } from '@/shared/photos/usePhotoDraft';
import { isOneOf } from '@/shared/types/isOneOf';

export type ReferenceSaveOptions = {
  readonly table: SharedReferenceTable;
  readonly fields: readonly ReferenceField[];
  readonly draft: ReferenceDraft;
  readonly photo: PhotoDraft;
  /** The entry being edited, if it was saved before. */
  readonly editedEntry?: ReferenceRow;
  readonly onSaved: (row: ReferenceRow) => void;
};

export type ReferenceSave = {
  readonly pending: boolean;
  readonly error: string;
  /** The entry as last saved; the next save updates it. */
  readonly editedEntry?: ReferenceRow;
  readonly message: string;
  readonly clearMessage: () => void;
  /** Takes away what the last save said, done or failed. */
  readonly clear: () => void;
  /** Saves the form; true once saved. */
  readonly submit: (event?: FormEvent<HTMLFormElement>) => Promise<boolean>;
};

// What a press sends: the row's values and the row as last saved, which a new one has not.
type Press = { readonly payload: Record<string, unknown>; readonly saved: ReferenceRow | undefined };

/** The save of the reference form and what it reports. */
export function useReferenceSave({
  table,
  fields,
  draft,
  photo,
  editedEntry: current,
  onSaved,
}: ReferenceSaveOptions): ReferenceSave {
  const { t, locale } = useI18n();
  const client = useQueryClient();
  const [savedEntry, setSavedEntry] = useState(current);
  const [said, setSaid] = useState<TranslationKey>();
  const [textsLost, setTextsLost] = useState(false);
  // This form's request: a new row keeps its id across the form's presses until it saves.
  const [request] = useState(() => crypto.randomUUID());
  const write = useSave({
    name: `reference ${table}`,
    save: async ({ payload, saved }: Press, [created]) => {
      const photoPath =
        table === 'plant_cultivars' && photo.dirty ? { photo_path: await photo.resolve(stageCataloguePhoto) } : {};
      const row = await saveReference(table, { ...payload, ...photoPath }, saved, created);
      const textsSaved = await saveTexts(client, locale, textSaves(table, row, draft.texts));
      return { row, textsSaved, readAgain: await readCatalogueAgain(client) };
    },
    requestIds: ({ saved }) => (saved ? 0 : 1),
    key: () => request,
  });
  async function submit(event?: FormEvent<HTMLFormElement>): Promise<boolean> {
    event?.preventDefault();
    if (write.pending || photo.blocked) return false;
    setSaid(undefined);
    setTextsLost(false);
    const outcome = await write.run({ payload: referencePayload(fields, draft.values), saved: savedEntry });
    if (outcome.status !== 'saved') return false;
    const { row, readAgain, textsSaved } = outcome.result;
    photo.change();
    setSavedEntry(row);
    draft.markSaved();
    // Texts not written stay typed, for the next press: the form is not left as saved.
    if (!textsSaved) {
      setTextsLost(true);
      return false;
    }
    draft.textsWritten();
    onSaved(row);
    setSaid(savedKey(readAgain));
    return true;
  }
  const failure = textsLost ? dataError('translation.notSaved') : write.failure;
  const { error, message } = saveWords(failure, said, t);
  return {
    pending: write.pending,
    error,
    editedEntry: savedEntry,
    message,
    clearMessage: () => setSaid(undefined),
    clear: () => {
      setSaid(undefined);
      setTextsLost(false);
      write.clear();
    },
    submit,
  };
}

// The translations the row asks for after its save; a table without texts of its own has none.
function textSaves(table: string, row: ReferenceRow, edits: RowTexts | undefined): TextSave[] {
  return edits && isOneOf(catalogueEntities, table) ? [{ entity: table, written: row, saved: row, edits }] : [];
}
