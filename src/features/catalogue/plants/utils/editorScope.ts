/*
 * Reads the entry being edited from the loaded catalogue and the current draft: the crop, the
 * cultivar, the family and the care guidance a cultivar inherits.
 */

import type { CropEditorScope, LoadedCrop } from '@/features/catalogue/plants/types/cropEditorScope';

import type { CropDraft } from './cropEditor';

/** The editor's scope, or nothing while the catalogue is loading or when the entry is not in it. */
export function editorScope(
  loaded: LoadedCrop | undefined,
  draft: CropDraft | undefined,
  { cropId, cultivarId }: { readonly cropId: string; readonly cultivarId?: string },
): CropEditorScope | undefined {
  if (!loaded || !draft) return undefined;
  const { data, catalogue } = loaded;
  const crop = data.plant_types.find((row) => row.id === cropId);
  const owner = cultivarId ? data.plant_cultivars.find((row) => row.id === cultivarId) : crop;
  const care = draft.rows.find((row) => row.table === 'plant_guidance');
  if (!crop || !owner || !care) return undefined;
  const family = data.plant_families.find((row) => row.id === (cultivarId ? crop.family_id : draft.details.family_id));
  return {
    ...loaded,
    draft,
    cropId,
    cultivarId,
    crop,
    owner,
    family,
    baseCare: data.plant_guidance.find((row) => row.plant_type_id === cropId && !row.cultivar_id),
    care,
    admin: data.isAdmin && catalogue.isAdmin,
  };
}
