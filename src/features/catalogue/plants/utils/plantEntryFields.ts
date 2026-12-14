/*
 * The fields of the family and crop form, as typed: their starting values from a saved entry,
 * the key that tells whether anything changed, and the heading of the form.
 */

import { DEFAULT_BORDER_DISTANCE_CM } from '@/domain/catalogue/catalogue';
import type { MoonPreference, PlantFamily, PlantType } from '@/domain/catalogue/catalogue';
import type { TranslationKey } from '@/shared/i18n/i18n';

/** What the family and crop form holds while it is edited. */
export type PlantEntryFields = {
  readonly name: string;
  readonly notes: string;
  readonly familyId: string;
  readonly plant: string;
  readonly row: string;
  readonly border: string;
  readonly scientificName: string;
  readonly livingMulchEnabled: boolean;
  readonly moonPreference: MoonPreference;
};

/** The form's values for a saved family or crop, or for a new entry. */
export function initialEntryFields(current?: PlantFamily | PlantType): PlantEntryFields {
  const crop = current && 'familyId' in current ? current : undefined;
  return {
    name: current?.name ?? '',
    notes: current?.notes ?? '',
    familyId: crop ? crop.familyId : '',
    plant: current?.plantSpacingCm?.toString() ?? '',
    row: current?.rowSpacingCm?.toString() ?? '',
    border: String(current && 'borderDistanceCm' in current ? current.borderDistanceCm : DEFAULT_BORDER_DISTANCE_CM),
    scientificName: crop ? (crop.scientificName ?? '') : '',
    livingMulchEnabled: crop ? (crop.livingMulchEnabled ?? false) : false,
    moonPreference: crop ? (crop.moonPreference ?? 'any') : 'any',
  };
}

/** A text that changes whenever any field does. */
export function entryFieldsKey(fields: PlantEntryFields): string {
  const { name, notes, familyId, plant, row, border, scientificName, livingMulchEnabled, moonPreference } = fields;
  return JSON.stringify([
    name,
    notes,
    familyId,
    plant,
    row,
    border,
    scientificName,
    livingMulchEnabled,
    moonPreference,
  ]);
}

/** The heading of a form for a new entry, by whether it can be saved and what it adds. */
export function newEntryHeading(kind: 'family' | 'plant', readOnly: boolean): TranslationKey {
  if (readOnly) return kind === 'plant' ? 'translation.viewCrop' : 'translation.viewFamily';
  return kind === 'plant' ? 'translation.addCrop' : 'translation.addPlantFamily';
}
