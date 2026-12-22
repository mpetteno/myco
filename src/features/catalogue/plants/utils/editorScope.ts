/*
 * Reads the entry being edited from the loaded catalogue and the current draft: the crop, the
 * cultivar and the family under their column names, as the form's fields name them, and the care
 * guidance a cultivar inherits.
 */

import type { CropEditorScope, LoadedCrop } from '@/features/catalogue/plants/types/cropEditorScope';
import { cropColumns, cultivarColumns, familyColumns } from '@/features/catalogue/utils/catalogueColumns';

import type { CropDraftState } from './cropDraftReducer';

/**
 * The editor's scope, or nothing while the catalogue is loading or when the entry is not in it;
 * `admin` says whether the person administers the catalogue.
 */
export function editorScope(
  loaded: LoadedCrop | undefined,
  drafts: CropDraftState | undefined,
  { cropId, cultivarId, admin }: { readonly cropId: string; readonly cultivarId?: string; readonly admin: boolean },
): CropEditorScope | undefined {
  if (!loaded || !drafts) return undefined;
  const { data, catalogue } = loaded;
  const { draft } = drafts;
  const cropEntry = catalogue.plants.find((item) => item.id === cropId);
  const cultivar = cultivarId ? catalogue.cultivars?.find((item) => item.id === cultivarId) : undefined;
  const care = draft.rows.find((row) => row.table === 'plant_guidance');
  if (!cropEntry || (cultivarId && !cultivar) || !care) return undefined;
  const familyId = cultivarId ? cropEntry.familyId : draft.details.family_id;
  const family = catalogue.families.find((item) => item.id === familyId);
  const crop = cropColumns(cropEntry);
  return {
    ...loaded,
    ...drafts,
    cropId,
    cultivarId,
    crop,
    owner: cultivar ? cultivarColumns(cultivar) : crop,
    family: family && familyColumns(family),
    baseCare: data.plant_guidance.find((row) => row.crop_id === cropId && !row.cultivar_id),
    care,
    admin,
  };
}
