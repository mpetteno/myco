/*
 * The save of the crop editor, on useSave: one call to save_crop, then the catalogue read again. A
 * press whose answer was lost may have been written, so it is kept as it was sent, and the next
 * press sends it again first, under its request id: the database answers what it wrote without
 * writing twice, and only what changed since goes in a second call, on the versions answered. A
 * refusal of the press sent again that says it was never written, or that someone changed the entry
 * since, lets the new press go on its own; one that passes, as of a time limit, keeps it. Discard
 * forgets it. The catalogue is out of date from the lost answer on, so an entry left then is read
 * before it is opened again. Once the entry is saved, the translations of what was typed over one,
 * and of the rows copied from inherited ones, are written (textEdits.ts).
 */

import { useQueryClient } from '@tanstack/react-query';
import type { QueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import type { ReferenceTablesWithCrops } from '@/domain/catalogue/referenceTables';
import {
  catalogueOutOfDate,
  fetchWithPlantCatalogue,
  readCatalogueAgain,
  referenceRead,
} from '@/features/catalogue/api/queries';
import { saveTexts } from '@/features/catalogue/localization/utils/saveTexts';
import { stageCataloguePhoto } from '@/features/catalogue/photos/api/cataloguePhotoRepository';
import { saveCropEditor } from '@/features/catalogue/plants/api/cropEditorRepository';
import type { CropEdit, CropEntry, CropRequest } from '@/features/catalogue/plants/api/cropEditorRepository';
import { draftChanged } from '@/features/catalogue/plants/utils/cropEditor';
import type { WrittenCrop } from '@/features/catalogue/plants/utils/cropEditor';
import { cropTextSaves } from '@/features/catalogue/plants/utils/draftTexts';
import { onWhatWasWritten } from '@/features/catalogue/plants/utils/writtenCrop';
import { mayHaveWritten, toDataError } from '@/shared/errors/dataError';
import { useSave } from '@/shared/hooks/useSave';
import type { Save } from '@/shared/hooks/useSave';
import { useI18n } from '@/shared/i18n/I18nProvider';
import type { PhotoDraft } from '@/shared/photos/usePhotoDraft';
import type { ErrorCodeName } from '@/shared/supabase/errorCodes';

/** What one press saves: the entry at its loaded versions, and the draft beside the one loaded. */
export type CropPress = { readonly entry: CropEntry; readonly edit: CropEdit };

/** What a save left: the catalogue read again, or nothing when that read failed, and the photo's path when it changed. */
export type SavedCrop = {
  readonly references: ReferenceTablesWithCrops | undefined;
  readonly photoPath: string | null | undefined;
  /** False when a translation the save asks for was not written. */
  readonly textsSaved: boolean;
};

/** The save of the crop editor, and the press it keeps. */
export type CropSave = Save<CropPress, SavedCrop> & {
  /** Forgets a press whose answer was lost, so it is not sent again; whether there was one. */
  readonly forget: () => boolean;
};

// The refusals that say nothing of the save itself: a time limit, or a session or a right that has ended.
const passing: readonly ErrorCodeName[] = ['timedOut', 'notAllowed'];

// A press as it was sent.
type SentPress = CropPress & { readonly request: CropRequest };

/**
 * The save of the crop editor: see the top of this file. `onWritten` is told what the editor's
 * next press starts from, once a press whose answer was lost turns out to be written.
 */
export function useCropSave(photo: PhotoDraft, onWritten: (press: CropPress) => void): CropSave {
  const client = useQueryClient();
  const { locale } = useI18n();
  const [unanswered, setUnanswered] = useState<SentPress>();
  async function send(sent: SentPress) {
    try {
      return await saveCropEditor(sent.entry, sent.edit, sent.request);
    } catch (problem) {
      const failure = toDataError(problem);
      const lost = mayHaveWritten(failure);
      setUnanswered(lost ? sent : undefined);
      if (lost) await catalogueOutOfDate(client);
      throw failure;
    }
  }
  function forget(): boolean {
    setUnanswered(undefined);
    return unanswered !== undefined;
  }
  const save = useSave({
    name: 'crop',
    save: async (press: CropPress) => {
      const written = unanswered && (await sentAgain(unanswered));
      const next = unanswered && written ? onTopOf(press, unanswered, written) : press;
      if (written) onWritten(next);
      if (unanswered) setUnanswered(undefined);
      const photoPath = press.entry.cultivarId ? await photo.resolve(stageCataloguePhoto) : undefined;
      const photoWritten = !!written && unanswered?.request.photoPath === photoPath;
      const sent =
        !photoWritten || draftChanged(next.edit.draft, next.edit.initialDraft)
          ? await send({
              ...next,
              request: { requestId: crypto.randomUUID(), photoPath: photoWritten ? undefined : photoPath },
            })
          : undefined;
      const answered = sent ? afterwards(written, sent) : written;
      // The press as pressed: a row it added in place of an inherited one is new in it.
      const textsSaved =
        !answered || (await saveTexts(client, locale, cropTextSaves(press.edit.draft, press.entry, answered)));
      return { references: await readSaved(client), photoPath, textsSaved };
    },
  });
  return { ...save, forget };
}

// What a press whose answer was lost wrote; nothing when a refusal settles that the new press goes on its own.
async function sentAgain({ entry, edit, request }: SentPress): Promise<WrittenCrop | undefined> {
  try {
    return await saveCropEditor(entry, edit, request);
  } catch (problem) {
    const failure = toDataError(problem);
    if (failure.refusal && !passing.includes(failure.refusal)) return undefined;
    throw failure;
  }
}

// What two saves of one press wrote: the later versions, and every row either wrote.
function afterwards(first: WrittenCrop | undefined, then: WrittenCrop): WrittenCrop {
  return { ...then, rows: new Map([...(first?.rows ?? []), ...then.rows]) };
}

// The new press on what the one before it wrote.
function onTopOf({ entry, edit }: CropPress, sent: SentPress, written: WrittenCrop): CropPress {
  return {
    entry: { ...entry, entryVersion: written.version, cropVersion: written.cropVersion },
    edit: onWhatWasWritten(edit.draft, sent.edit, written.rows),
  };
}

// The reference data once the catalogue was read again after a save; none when a read failed.
async function readSaved(client: QueryClient): Promise<ReferenceTablesWithCrops | undefined> {
  if (!(await readCatalogueAgain(client))) return undefined;
  return fetchWithPlantCatalogue(client, referenceRead).catch(() => undefined);
}
