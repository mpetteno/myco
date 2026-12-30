/*
 * The stand-in for cropEditorRepository in the UI tests: a crop save is logged in `writes` with
 * the payload the real repository would send, a new photo path lands on the cultivar in the
 * fixture's catalogue, and `afterCropSave` lets a test change the fixture as the database would.
 * An entry or a crop of another version than the one named is refused as changed, and a save
 * raises the version of what it wrote; `losing('saveCrop')` loses the answer of the next one, and
 * the same request sent again gets the answer of the first.
 */

import { catalogueTexts } from '@/features/catalogue/api/catalogueErrors';
import type * as Real from '@/features/catalogue/plants/api/cropEditorRepository';
import { cropChanges, cropDetailsPayload } from '@/features/catalogue/plants/utils/cropEditor';
import type { WrittenCrop } from '@/features/catalogue/plants/utils/cropEditor';
import type { Mutable } from '@/shared/types/mutable';

import { wordedBy } from './failures';
import { answer, catalogueWrite, fixture, refusal, replayed, standsInFor, wroteRow } from './fixture';

// What the last save of each entry answered, for the same request sent again.
const written = new Map<string, WrittenCrop>();

export const saveCropEditor: typeof Real.saveCropEditor = async (entry, edit, request) => {
  const { draft, initialDraft } = edit;
  const { photoPath, requestId } = request;
  const { cropId, cultivarId, entryVersion, cropVersion } = entry;
  const data = fixture();
  const crop = data.catalogue?.crops.find((item) => item.id === cropId);
  const cultivar = data.catalogue?.cultivars?.find((item) => item.id === cultivarId);
  const owner = cultivar ?? crop;
  const mapError = wordedBy(catalogueTexts);
  const row = `crop ${cultivarId ?? cropId}`;
  const content = { entry, edit, photoPath };
  const refused = data.refusedOnce;
  delete data.refusedOnce;
  if (refused) throw mapError(refusal(refused));
  if (replayed(row, requestId, content, mapError)) return written.get(row) as WrittenCrop;
  if ((owner && owner.version !== entryVersion) || (crop && crop.version !== cropVersion))
    throw mapError(refusal('40001'));
  const changes = cropChanges(draft, initialDraft, cropId, cultivarId);
  await catalogueWrite(
    {
      table: 'crop_editor',
      cropId,
      cultivarId,
      version: entryVersion,
      cropVersion,
      draft,
      details: cropDetailsPayload(draft),
      changes: changes.map(({ change }) => change),
      ...(photoPath === undefined ? {} : { photoPath }),
    },
    mapError,
  );
  if (photoPath !== undefined && cultivar) (cultivar as Mutable<typeof cultivar>).photoPath = photoPath;
  if (owner) (owner as Mutable<typeof owner>).version++;
  data.afterCropSave?.(draft);
  const saved: WrittenCrop = {
    version: owner?.version ?? entryVersion + 1,
    cropVersion: crop?.version ?? cropVersion,
    rows: new Map(
      changes.map(({ key, change }) => [
        key,
        change.remove ? null : { id: change.id ?? `saved-${key}`, version: (change.version ?? 0) + 1 },
      ]),
    ),
  };
  wroteRow(row, requestId, content);
  written.set(row, saved);
  answer('saveCrop', mapError);
  return saved;
};

standsInFor<typeof Real>({ saveCropEditor });
