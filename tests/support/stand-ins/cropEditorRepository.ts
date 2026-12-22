/*
 * The stand-in for cropEditorRepository in the UI tests: a crop save is logged in `writes` with
 * the payload the real repository would send, a new photo path lands on the cultivar in the
 * fixture's catalogue, and `afterCropSave` lets a test change the fixture as the database would.
 */

import { catalogueTexts } from '@/features/catalogue/api/catalogueErrors';
import type * as Real from '@/features/catalogue/plants/api/cropEditorRepository';
import { cropChanges, cropDetailsPayload } from '@/features/catalogue/plants/utils/cropEditor';
import type { Mutable } from '@/shared/types/mutable';

import { wordedBy } from './failures';
import { catalogueWrite, fixture, standsInFor } from './fixture';

export const saveCropEditor: typeof Real.saveCropEditor = async (entry, { draft, initialDraft }, photoPath) => {
  const { cropId, cultivarId, entryVersion, cropVersion } = entry;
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
  const data = fixture();
  const cultivar = data.catalogue?.cultivars?.find((item) => item.id === cultivarId);
  if (photoPath !== undefined && cultivar) (cultivar as Mutable<typeof cultivar>).photoPath = photoPath;
  data.afterCropSave?.(draft);
};

standsInFor<typeof Real>({ saveCropEditor });
