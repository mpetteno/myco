/*
 * The fields of the family and crop form, as typed: their starting values from a saved entry,
 * the key that tells whether anything changed, and the heading of the form.
 */

import { DEFAULT_BORDER_DISTANCE_CM } from '@/domain/catalogue/catalogue';
import type { MoonPreference, PlantFamily, Crop } from '@/domain/catalogue/catalogue';
import type { PlantEntryKind } from '@/features/catalogue/plants/types/plantDetail';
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
  readonly formats: readonly string[];
  /** Of a family: advice notes its green manure before a crop of the same family. */
  readonly greenManureNote: boolean;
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
    formats: crop?.formats ?? [],
    greenManureNote: current && !('familyId' in current) ? (current.greenManureNote ?? false) : false,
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
    formats,
    greenManureNote,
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
    formats,
    greenManureNote,
  ]);
}

/** The heading of a form for a new entry, by what it adds. */
export function newEntryHeading(kind: PlantEntryKind): TranslationKey {
  return kind === 'crop' ? 'catalogue.addCrop' : 'catalogue.addPlantFamily';
}
