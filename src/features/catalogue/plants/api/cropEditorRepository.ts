/*
 * Saves the crop editor in one call to save_crop: the details of the crop or cultivar and every
 * changed row, all or nothing. The call names the loaded version of the entry and of its crop.
 * It names its request too: sent again after a lost answer, the same call writes nothing and
 * answers what the first one wrote.
 * See docs/catalogues.md, "Crops, cultivars and reference guidance".
 */

import { catalogueTexts } from '@/features/catalogue/api/catalogueErrors';
import { cropChanges, cropDetailsPayload } from '@/features/catalogue/plants/utils/cropEditor';
import type { CropDraft, RowRevision, WrittenCrop } from '@/features/catalogue/plants/utils/cropEditor';
import { photoTexts } from '@/shared/photos/photoErrors';
import { call } from '@/shared/supabase/database';
import { checked, integer, rowOf, text } from '@/shared/supabase/rows';

/** The entry being saved, with the versions it was loaded at. */
export type CropEntry = {
  readonly cropId: string;
  readonly cultivarId?: string;
  readonly entryVersion: number;
  readonly cropVersion: number;
};

/** The edited draft and the draft as it was loaded. */
export type CropEdit = { readonly draft: CropDraft; readonly initialDraft: CropDraft };

/** What goes with an edit: the request, and the cultivar's new photo; no path leaves the photo as it is, null removes it. */
export type CropRequest = { readonly requestId: string; readonly photoPath?: string | null };

/** Saves the edit and answers the versions it wrote; the same request again answers the same. */
export async function saveCropEditor(
  { cropId, cultivarId, entryVersion: version, cropVersion }: CropEntry,
  { draft, initialDraft }: CropEdit,
  { requestId, photoPath }: CropRequest,
): Promise<WrittenCrop> {
  const changes = cropChanges(draft, initialDraft, cropId, cultivarId);
  const answer = await call(
    'save_crop',
    {
      p_crop_id: cropId,
      p_cultivar_id: cultivarId ?? null,
      p_expected_version: version,
      p_expected_crop_version: cropVersion,
      p_details: cropDetailsPayload(draft),
      p_changes: changes.map(({ change }) => change),
      ...(photoPath === undefined ? {} : { p_photo_path: photoPath, p_set_photo: true }),
      p_request_id: requestId,
    },
    // A photo the database no longer accepts keeps its own words.
    { texts: { ...catalogueTexts, ...photoTexts } },
  );
  const written = rowOf(answer);
  const rows = checked(written, 'rows', isList);
  return {
    version: integer(written, 'version'),
    cropVersion: integer(written, 'crop_version'),
    rows: new Map(changes.map(({ key }, index) => [key, revisionOf(rows[index])])),
  };
}

function isList(value: unknown): value is readonly unknown[] {
  return Array.isArray(value);
}

// The row a change wrote; none for a row it removed.
function revisionOf(row: unknown): RowRevision | null {
  if (row === null) return null;
  const saved = rowOf(row);
  return { id: text(saved, 'id'), version: integer(saved, 'version') };
}
