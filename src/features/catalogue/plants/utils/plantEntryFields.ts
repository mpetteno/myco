/*
 * The fields of the family and crop form, as typed: their starting values from a saved entry,
 * the key that tells whether anything changed, and the heading of the form.
 */

import { DEFAULT_BORDER_DISTANCE_CM } from '@/domain/catalogue/catalogue';
import type { MoonPreference, PlantFamily, Crop } from '@/domain/catalogue/catalogue';
import type { TranslationKey } from '@/shared/i18n/i18n';

/** What the family and crop form holds while it is edited. */
export type PlantEntryFields = {
  readonly name: string;
  readonly notes: string;
  readonly familyId: string;
  readonly plantSpacingCm: string;
  readonly rowSpacingCm: string;
  readonly borderDistanceCm: string;
  readonly scientificName: string;
  readonly livingMulchEnabled: boolean;
  readonly moonPreference: MoonPreference;
};

/** The form's values for a saved family or crop, or for a new entry. */
export function initialEntryFields(current?: PlantFamily | Crop): PlantEntryFields {
  const crop = current && 'familyId' in current ? current : undefined;
  return {
    name: current?.name ?? '',
    notes: current?.notes ?? '',
    familyId: crop ? crop.familyId : '',
    plantSpacingCm: current?.plantSpacingCm?.toString() ?? '',
    rowSpacingCm: current?.rowSpacingCm?.toString() ?? '',
    borderDistanceCm: String(
      current && 'borderDistanceCm' in current ? current.borderDistanceCm : DEFAULT_BORDER_DISTANCE_CM,
    ),
    scientificName: crop ? (crop.scientificName ?? '') : '',
    livingMulchEnabled: crop ? (crop.livingMulchEnabled ?? false) : false,
    moonPreference: crop ? (crop.moonPreference ?? 'any') : 'any',
  };
}

/** A text that changes whenever any field does. */
export function entryFieldsKey(fields: PlantEntryFields): string {
  const {
    name,
    notes,
    familyId,
    plantSpacingCm: plant,
    rowSpacingCm: row,
    borderDistanceCm: border,
    scientificName,
    livingMulchEnabled,
    moonPreference,
  } = fields;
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
export function newEntryHeading(kind: 'family' | 'crop', readOnly: boolean): TranslationKey {
  if (readOnly) return kind === 'crop' ? 'translation.viewCrop' : 'translation.viewFamily';
  return kind === 'crop' ? 'translation.addCrop' : 'translation.addPlantFamily';
}
