/*
 * The save of the crop editor, on useSave: one call to save_crop, then the catalogue read again. A
 * press whose answer was lost may have been written, so it is kept as it was sent, and the next
 * press sends it again first, under its request id: the database answers what it wrote without
 * writing twice, and only what changed since goes in a second call, on the versions answered. A
 * refusal of the press sent again says it was never written, or that someone changed the entry
 * since: the new press then goes on its own.
 */

import { useQueryClient } from '@tanstack/react-query';
import type { QueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import type { ReferenceTablesWithCrops } from '@/domain/catalogue/referenceTables';
import { fetchWithPlantCatalogue, readCatalogueAgain, referenceRead } from '@/features/catalogue/api/queries';
import { stageCataloguePhoto } from '@/features/catalogue/photos/api/cataloguePhotoRepository';
import { saveCropEditor } from '@/features/catalogue/plants/api/cropEditorRepository';
import type { CropEdit, CropEntry, CropRequest } from '@/features/catalogue/plants/api/cropEditorRepository';
import { draftChanged } from '@/features/catalogue/plants/utils/cropEditor';
import type { WrittenCrop } from '@/features/catalogue/plants/utils/cropEditor';
import { onWhatWasWritten } from '@/features/catalogue/plants/utils/writtenCrop';
import { mayHaveWritten, toDataError } from '@/shared/errors/dataError';
import { useSave } from '@/shared/hooks/useSave';
import type { Save } from '@/shared/hooks/useSave';
import type { PhotoDraft } from '@/shared/photos/usePhotoDraft';

/** What one press saves: the entry at its loaded versions, and the draft beside the one loaded. */
export type CropPress = { readonly entry: CropEntry; readonly edit: CropEdit };

/** What a save left: the catalogue read again, or nothing when that read failed, and the photo's path when it changed. */
export type SavedCrop = {
  readonly references: ReferenceTablesWithCrops | undefined;
  readonly photoPath: string | null | undefined;
};

// A press as it was sent.
type SentPress = CropPress & { readonly request: CropRequest };

/**
 * The save of the crop editor: see the top of this file. `onWritten` is told what the editor's
 * next press starts from, once a press whose answer was lost turns out to be written.
 */
export function useCropSave(photo: PhotoDraft, onWritten: (press: CropPress) => void): Save<CropPress, SavedCrop> {
  const client = useQueryClient();
  const [unanswered, setUnanswered] = useState<SentPress>();
  async function send(sent: SentPress) {
    try {
      await saveCropEditor(sent.entry, sent.edit, sent.request);
    } catch (problem) {
      const failure = toDataError(problem);
      setUnanswered(mayHaveWritten(failure) ? sent : undefined);
      throw failure;
    }
  }
  return useSave({
    name: 'crop',
    save: async (press: CropPress) => {
      const written = unanswered && (await sentAgain(unanswered));
      const next = unanswered && written ? onTopOf(press, unanswered, written) : press;
      if (written) onWritten(next);
      if (unanswered) setUnanswered(undefined);
      const photoPath = press.entry.cultivarId ? await photo.resolve(stageCataloguePhoto) : undefined;
      const photoWritten = !!written && unanswered?.request.photoPath === photoPath;
      if (!photoWritten || draftChanged(next.edit.draft, next.edit.initialDraft))
        await send({
          ...next,
          request: { requestId: crypto.randomUUID(), photoPath: photoWritten ? undefined : photoPath },
        });
      return { references: await readSaved(client), photoPath };
    },
  });
}

// What a press whose answer was lost wrote; nothing when the database refuses it, which wrote nothing.
async function sentAgain({ entry, edit, request }: SentPress): Promise<WrittenCrop | undefined> {
  try {
    return await saveCropEditor(entry, edit, request);
  } catch (problem) {
    const failure = toDataError(problem);
    if (mayHaveWritten(failure)) throw failure;
    return undefined;
  }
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
