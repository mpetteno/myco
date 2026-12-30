/*
 * The family and crop form while it is open, on the catalogue's form hook: the fields as typed
 * and the save of a family or a crop. A spacing the browser cannot read is refused, not saved
 * as no spacing. A saved family has its care rules beside its fields (useFamilyCare): a save
 * with a change to them writes the family and its rules in one call, all or nothing, under a
 * request kept until it is answered: pressed again after a lost answer, the same save is the
 * same request, which the database answers without writing twice.
 * See docs/catalogues.md, "Using the catalogue".
 */

import { useQueryClient } from '@tanstack/react-query';
import { useRef } from 'react';

import { parseSpacingCm, validateDetails, validateCropDetails } from '@/domain/catalogue/catalogue';
import type { FamilyDetails, CropDetails, PlantFamily, Crop } from '@/domain/catalogue/catalogue';
import { saveFamily, saveCrop } from '@/features/catalogue/api/catalogueRepository';
import { useCatalogueForm } from '@/features/catalogue/hooks/useCatalogueForm';
import type { CatalogueForm } from '@/features/catalogue/hooks/useCatalogueForm';
import { saveFamilyEditor } from '@/features/catalogue/plants/api/familyRepository';
import { useFamilyCare } from '@/features/catalogue/plants/hooks/useFamilyCare';
import type { FamilyCare } from '@/features/catalogue/plants/hooks/useFamilyCare';
import type { PlantEntryKind } from '@/features/catalogue/plants/types/plantDetail';
import type { RowRevision } from '@/features/catalogue/plants/utils/cropEditor';
import { entryFieldsKey, initialEntryFields } from '@/features/catalogue/plants/utils/plantEntryFields';
import type { PlantEntryFields } from '@/features/catalogue/plants/utils/plantEntryFields';
import { invalidError } from '@/shared/errors/dataError';
import { sendWithKeptIds } from '@/shared/hooks/useSave';
import { focusFirstInvalid } from '@/shared/ui/focusFirstInvalid';
import { isFormControl } from '@/shared/ui/formControl';

/** A family or a crop, as the form saves it. */
export type PlantEntry = PlantFamily | Crop;

export type PlantEntryFormOptions = {
  readonly kind: PlantEntryKind;
  readonly current: PlantEntry | undefined;
  readonly onCancel: () => void;
  /** Called with the entry as saved, and whether the catalogue was read again after it. */
  readonly onSaved?: (entry: PlantEntry, readAgain: boolean) => void;
};

/** The form of a family or a crop, and the care rules of a saved family. */
export type PlantEntryFormState = CatalogueForm<PlantEntryFields, PlantEntry> & { readonly care: FamilyCare };

/** The edited family or crop and its save. */
export function usePlantEntryForm({ kind, current, onCancel, onSaved }: PlantEntryFormOptions): PlantEntryFormState {
  const client = useQueryClient();
  const care = useFamilyCare(kind === 'family' ? current?.id : undefined);
  // The revisions of the care rules the last save wrote, which their translations are written at.
  const written = useRef<ReadonlyMap<string, RowRevision | null>>(new Map());
  const form = useCatalogueForm({
    name: kind === 'family' ? 'plant family' : 'crop',
    current,
    initial: (entry) => initialEntryFields(entry),
    compared: entryFieldsKey,
    details: (fields, form) => entryDetails(kind, fields, form),
    check: (details) => {
      if ('familyId' in details) return invalidError(validateCropDetails(details));
      const problem = care.problem();
      return invalidError(validateDetails(details) ?? (problem ? { key: problem } : null));
    },
    save: async (details, saved, created): Promise<PlantEntry> => {
      if ('familyId' in details) return saveCrop(details, saved && 'familyId' in saved ? saved : undefined, created);
      const changes = saved ? care.changes(saved.id) : [];
      if (!saved || !changes.length) return saveFamily(details, saved, created);
      // What is sent names the request: the family at its version, its details and the changes.
      const key = JSON.stringify([saved.id, saved.version, details, changes]);
      const answered = await sendWithKeptIds(client, { name: 'family care', key, count: 1 }, ([requestId]) =>
        saveFamilyEditor(details, saved, changes, requestId),
      );
      written.current = answered.rows;
      care.wrote(answered.rows);
      return answered.family;
    },
    unsaved: care.dirty,
    textEntity: kind === 'family' ? 'plant_families' : 'crops',
    otherTexts: { saves: () => care.textSaves(written.current), done: care.textsWritten },
    onRefused: focusFirstInvalid,
    onDiscard: onCancel,
    onSaved,
  });
  return { ...form, care };
}

// What a save sends of a family, or of a crop with its family and traits.
function entryDetails(
  kind: PlantEntryKind,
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
  if (kind === 'family') return { ...details, greenManureNote: fields.greenManureNote };
  const { familyId, borderDistanceCm: border, scientificName, livingMulchEnabled, moonPreference, formats } = fields;
  return {
    ...details,
    familyId,
    borderDistanceCm: Number(border),
    scientificName,
    livingMulchEnabled,
    moonPreference,
    formats,
  };
}

// A field the browser cannot read (`30cm`) reports an empty value: it is refused, not saved as no spacing.
function spacingCm(form: HTMLFormElement | null, id: string, value: string): number | null {
  const field = form?.elements.namedItem(id);
  return isFormControl(field) && field.validity.badInput ? Number.NaN : parseSpacingCm(value);
}
