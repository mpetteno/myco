/*
 * Exports a garden with the photos of its notes, and makes a new garden from such a file. The
 * photos of an import are uploaded first, under the id the new garden will have; then one call
 * writes everything else, or nothing. Sent again after a lost answer under the same id, it
 * uploads no photo twice and answers the garden already made. See docs/saved-gardens.md,
 * "Moving a garden".
 */

import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import {
  MAX_GARDEN_FILE_BYTES,
  gardenFileText,
  photosOf,
  readGardenRows,
  withOnlyPhotos,
} from '@/domain/gardens/gardenTransfer';
import type { CatalogueIds, FilePhoto, GardenFile } from '@/domain/gardens/gardenTransfer';
import { savedGardenFromRow } from '@/features/gardens/api/gardenRepository';
import { dataError, toDataError } from '@/shared/errors/dataError';
import { base64Of, bytesOfBase64 } from '@/shared/files/base64';
import { downloadPhoto, uploadStagedPhoto } from '@/shared/photos/photoRepository';
import { getSupabaseClient } from '@/shared/supabase/client';
import { call } from '@/shared/supabase/database';
import type { Answer } from '@/shared/supabase/database';
import { readAll } from '@/shared/supabase/paging';
import { rowOf, text } from '@/shared/supabase/rows';
import { browserTimeZone } from '@/shared/supabase/timeZone';

import { gardenExportTexts, gardenImportTexts } from './gardenTransferErrors';

// How many photos travel at once.
const PHOTOS_AT_ONCE = 4;

/** A garden's file as text, and how many photos it lacks because storage no longer has them. */
export type ExportedGarden = { readonly text: string; readonly photosLeftOut: number };

export async function exportGarden(gardenId: string): Promise<ExportedGarden> {
  const rows = readGardenRows(await call('export_garden', { p_garden_id: gardenId }, { texts: gardenExportTexts }));
  const ids = photosOf(rows);
  const photos = new Map<string, FilePhoto>();
  await inTurns(ids, async (id) => {
    const photo = await storedPhoto(`${gardenId}/${id}`);
    if (photo) photos.set(id, photo);
  });
  const kept = withOnlyPhotos(rows, new Set(photos.keys()));
  const content = gardenFileText({ ...kept, photos: Object.fromEntries(photos) });
  // The import takes no larger file: one that cannot come back is no copy.
  if (content.length > MAX_GARDEN_FILE_BYTES) throw dataError('gardenTransfer.exportTooLarge');
  return { text: content, photosLeftOut: ids.length - photos.size };
}

/** Makes the garden of a checked file under `id`, which a retry of the same import repeats. */
export async function importGarden(id: string, { photos, ...rows }: GardenFile): Promise<SavedGarden> {
  await inTurns(photosOf(rows), async (photo) => {
    const { type, data } = photos[photo];
    await uploadStagedPhoto(`${id}/${photo}`, new File([bytesOfBase64(data)], photo, { type }), () =>
      stageImportPhoto(id, photo),
    );
  });
  const garden = await call(
    'import_garden',
    { p_garden_id: id, p_time_zone: browserTimeZone(), p_data: rows },
    { texts: gardenImportTexts },
  );
  return savedGardenFromRow(rowOf(garden));
}

/** The ids of the catalogue's crops, cultivars, mulches and mixtures. */
export async function loadCatalogueIds(): Promise<CatalogueIds> {
  const client = getSupabaseClient();
  const [crops, cultivars, mulches, mixtures] = await Promise.all([
    readIds((from, to) => client.from('crops').select('id').order('id').range(from, to)),
    readIds((from, to) => client.from('plant_cultivars').select('id').order('id').range(from, to)),
    readIds((from, to) => client.from('mulch_types').select('id').order('id').range(from, to)),
    readIds((from, to) => client.from('seed_mixtures').select('id').order('id').range(from, to)),
  ]);
  return { crops, cultivars, mulches, mixtures };
}

async function readIds(page: (from: number, to: number) => Answer): Promise<ReadonlySet<string>> {
  return new Set((await readAll(page)).map((row) => text(row, 'id')));
}

// Records the path of a photo of the garden to come, and says whether its file is already stored.
const stageImportPhoto = async (gardenId: string, photoId: string): Promise<boolean> =>
  (await call('stage_import_photo', { p_garden_id: gardenId, p_photo_id: photoId }, { texts: gardenImportTexts })) ===
  true;

// A photo as the file holds it; none when its file is gone from storage.
async function storedPhoto(path: string): Promise<FilePhoto | undefined> {
  try {
    const photo = await downloadPhoto(path);
    return photoInFile(photo.type, await base64Of(photo));
  } catch (problem) {
    if (toDataError(problem).kind === 'gone') return undefined;
    throw problem;
  }
}

function photoInFile(type: string, data: string): FilePhoto {
  if (type !== 'image/jpeg' && type !== 'image/png' && type !== 'image/webp') throw dataError('photo.loadFailed');
  return { type, data };
}

// Runs `work` on every item, a few at a time so that a phone holds few photos at once. The first
// failure stops the rest.
async function inTurns<Item>(items: readonly Item[], work: (item: Item) => Promise<void>): Promise<void> {
  for (let at = 0; at < items.length; at += PHOTOS_AT_ONCE)
    await Promise.all(items.slice(at, at + PHOTOS_AT_ONCE).map(work));
}
