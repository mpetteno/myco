/*
 * The family and crop form while it is open, on the catalogue's form hook: the fields as typed
 * and the save of a family or a crop. A spacing the browser cannot read is refused, not saved
 * as no spacing. See docs/catalogues.md, "Using the catalogue".
 */

import { parseSpacingCm, validateDetails, validateCropDetails } from '@/domain/catalogue/catalogue';
import type { FamilyDetails, CropDetails, PlantFamily, Crop } from '@/domain/catalogue/catalogue';
import { saveFamily, saveCrop } from '@/features/catalogue/api/catalogueRepository';
import { useCatalogueForm } from '@/features/catalogue/hooks/useCatalogueForm';
import type { CatalogueForm } from '@/features/catalogue/hooks/useCatalogueForm';
import { entryFieldsKey, initialEntryFields } from '@/features/catalogue/plants/utils/plantEntryFields';
import type { PlantEntryFields } from '@/features/catalogue/plants/utils/plantEntryFields';
import { invalidError } from '@/shared/errors/dataError';
import { focusFirstInvalid } from '@/shared/ui/focusFirstInvalid';
import { isFormControl } from '@/shared/ui/formControl';

/** A family or a crop, as the form saves it. */
export type PlantEntry = PlantFamily | Crop;

export type PlantEntryFormOptions = {
  readonly kind: 'family' | 'crop';
  readonly current: PlantEntry | undefined;
  readonly readOnly: boolean;
  readonly onCancel: () => void;
  /** Called with the entry as saved, and whether the catalogue was read again after it. */
  readonly onSaved?: (entry: PlantEntry, readAgain: boolean) => void;
};

/** The edited family or crop and its save. */
export function usePlantEntryForm({
  kind,
  current,
  readOnly,
  onCancel,
  onSaved,
}: PlantEntryFormOptions): CatalogueForm<PlantEntryFields, PlantEntry> {
  return useCatalogueForm({
    name: kind === 'family' ? 'plant family' : 'crop',
    current,
    initial: (entry) => initialEntryFields(entry),
    compared: entryFieldsKey,
    details: (fields, form) => entryDetails(kind, fields, form),
    check: (details) =>
      'familyId' in details ? invalidError(validateCropDetails(details)) : invalidError(validateDetails(details)),
    save: (details, saved, created): Promise<PlantEntry> =>
      'familyId' in details
        ? saveCrop(details, saved && 'familyId' in saved ? saved : undefined, created)
        : saveFamily(details, saved, created),
    readOnly,
    onRefused: focusFirstInvalid,
    onDiscard: onCancel,
    onSaved,
  });
}

// What a save sends of a family, or of a crop with its family and traits.
function entryDetails(
  kind: 'family' | 'crop',
  fields: PlantEntryFields,
  form: HTMLFormElement | null,
): FamilyDetails | CropDetails {
  const { name, notes, plantSpacingCm: plant, rowSpacingCm: row } = fields;
  const details = {
    name,
    notes,
    plantSpacingCm: spacingCm(form, 'catalogue-plant-spacing', plant),
    rowSpacingCm: spacingCm(form, 'catalogue-row-spacing', row),
  };
  if (kind === 'family') return details;
  const { familyId, borderDistanceCm: border, scientificName, livingMulchEnabled, moonPreference } = fields;
  return { ...details, familyId, borderDistanceCm: Number(border), scientificName, livingMulchEnabled, moonPreference };
}

// A field the browser cannot read (`30cm`) reports an empty value: it is refused, not saved as no spacing.
function spacingCm(form: HTMLFormElement | null, id: string, value: string): number | null {
  const field = form?.elements.namedItem(id);
  return isFormControl(field) && field.validity.badInput ? Number.NaN : parseSpacingCm(value);
}
