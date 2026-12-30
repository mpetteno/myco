/*
 * The mulch material form while it is open, on the catalogue's form hook: the fields as edited
 * and the save. The default depth counts only for a material estimated in bulk.
 * See docs/mulch.md, "Quantity estimates".
 */

import { validateMulchDetails, validMulchMeasurement } from '@/domain/catalogue/mulchCatalogue';
import type { MulchDetails, MulchEstimateMode, MulchLook, MulchType } from '@/domain/catalogue/mulchCatalogue';
import { mulchEstimateSettings } from '@/domain/layout/mulchEstimate';
import { useCatalogueForm } from '@/features/catalogue/hooks/useCatalogueForm';
import type { CatalogueForm } from '@/features/catalogue/hooks/useCatalogueForm';
import { saveMulchType } from '@/features/catalogue/mulch-materials/api/mulchCatalogueRepository';
import { dataError, invalidError } from '@/shared/errors/dataError';

export type MulchFields = {
  readonly categoryId: string;
  readonly name: string;
  readonly notes: string;
  /** What the material looks like on the ground: the colour it is drawn in. */
  readonly look: MulchLook;
  readonly estimateMode: MulchEstimateMode;
  /** The default depth in centimetres, as typed. */
  readonly depthCm: string;
};

export type MulchTypeFormOptions = {
  readonly current: MulchType | undefined;
  /** The category a new material starts in. */
  readonly defaultCategoryId: string;
  /** Called with the material as saved, and whether the catalogue was read again after it. */
  readonly onSaved: (entry: MulchType, readAgain: boolean) => void;
  readonly onCancel: () => void;
};

/** The edited mulch material and its save. */
export function useMulchTypeForm({
  current,
  defaultCategoryId,
  onSaved,
  onCancel,
}: MulchTypeFormOptions): CatalogueForm<MulchFields, MulchType> {
  return useCatalogueForm({
    name: 'mulch material',
    current,
    initial: (entry) => initialFields(entry, defaultCategoryId),
    compared: comparedFields,
    details: mulchDetails,
    check: refusal,
    save: saveMulchType,
    textEntity: 'mulch_types',
    onDiscard: onCancel,
    onSaved,
  });
}

function initialFields(current: MulchType | undefined, defaultCategoryId: string): MulchFields {
  const settings = current && mulchEstimateSettings(current);
  return {
    categoryId: current?.categoryId ?? defaultCategoryId,
    name: current?.name ?? '',
    notes: current?.notes ?? '',
    look: current?.look ?? 'other',
    estimateMode: settings?.estimateMode ?? 'bulk',
    depthCm: settings?.defaultDepthCm?.toString() ?? '',
  };
}

// What the form compares to tell whether it has unsaved changes; the depth counts only in bulk.
function comparedFields({ name, notes, categoryId, look, estimateMode, depthCm: depth }: MulchFields): unknown {
  return [name, notes, categoryId, look, estimateMode, estimateMode === 'bulk' ? depth : ''];
}

// What a save sends: the depth only for a material estimated in bulk, and only when typed.
function mulchDetails({ name, notes, categoryId, look, estimateMode, depthCm: depth }: MulchFields): MulchDetails {
  const defaultDepthCm = estimateMode === 'bulk' && depth !== '' ? Number(depth) : undefined;
  return { name, notes, categoryId, look, estimateMode, defaultDepthCm };
}

// Why a material cannot be saved: its depth first, as the form shows it, then its other fields.
function refusal(details: MulchDetails) {
  const { defaultDepthCm } = details;
  if (defaultDepthCm !== undefined && !validMulchMeasurement(defaultDepthCm))
    return dataError('mulch.invalidDepth', { kind: 'invalid' });
  return invalidError(validateMulchDetails(details));
}
