/*
 * The stand-in for cropEditorRepository in the UI tests: a crop save is logged in `writes` with
 * the payload the real repository would send, a new photo path lands on the cultivar in the
 * fixture's catalogue, and `afterCropSave` lets a test change the fixture as the database would.
 * An entry or a crop of another version than the one named is refused as changed, and a save
 * raises the version of what it wrote; `losing('saveCrop')` loses the answer of the next one.
 */

import { catalogueTexts } from '@/features/catalogue/api/catalogueErrors';
import type * as Real from '@/features/catalogue/plants/api/cropEditorRepository';
import { cropChanges, cropDetailsPayload } from '@/features/catalogue/plants/utils/cropEditor';
import type { Mutable } from '@/shared/types/mutable';

import { wordedBy } from './failures';
import { answer, catalogueWrite, fixture, refusal, standsInFor } from './fixture';

export const saveCropEditor: typeof Real.saveCropEditor = async (entry, { draft, initialDraft }, photoPath) => {
  const { cropId, cultivarId, entryVersion, cropVersion } = entry;
  const data = fixture();
  const crop = data.catalogue?.crops.find((item) => item.id === cropId);
  const cultivar = data.catalogue?.cultivars?.find((item) => item.id === cultivarId);
  const owner = cultivar ?? crop;
  if ((owner && owner.version !== entryVersion) || (crop && crop.version !== cropVersion))
    throw wordedBy(catalogueTexts)(refusal('40001'));
  await catalogueWrite(
    {
      table: 'crop_editor',
      cropId,
      cultivarId,
      version: entryVersion,
      cropVersion,
      draft,
      details: cropDetailsPayload(draft),
      changes: cropChanges(draft, initialDraft, cropId, cultivarId),
      ...(photoPath === undefined ? {} : { photoPath }),
    },
    wordedBy(catalogueTexts),
  );
  if (photoPath !== undefined && cultivar) (cultivar as Mutable<typeof cultivar>).photoPath = photoPath;
  if (owner) (owner as Mutable<typeof owner>).version++;
  data.afterCropSave?.(draft);
  answer('saveCrop', wordedBy(catalogueTexts));
};

standsInFor<typeof Real>({ saveCropEditor });
