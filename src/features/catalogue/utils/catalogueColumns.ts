/*
 * The plant catalogue's entries under their column names, for the two editors whose forms are
 * keyed by column: the crop editor and the shared reference editor. The plant catalogue reads
 * them once, with the app's names (catalogueRepository.ts); these are the same values, and an
 * empty one is null, as the database sends it. See docs/catalogues.md, "Database and
 * administrators".
 */

import type { PlantCultivar, PlantFamily, Crop } from '@/domain/catalogue/catalogue';
import type { ReferenceField, ReferenceTablesWithCrops, ReferenceRow } from '@/domain/catalogue/referenceTables';

/** A table a reference field can name an entry of. */
export type ReferencedTable = NonNullable<ReferenceField['reference']>;

export const familyColumns = (family: PlantFamily): ReferenceRow => ({
  id: family.id,
  version: family.version,
  name: family.name,
  notes: family.notes,
  plant_spacing_cm: family.plantSpacingCm ?? null,
  row_spacing_cm: family.rowSpacingCm ?? null,
});

export const cropColumns = (crop: Crop): ReferenceRow => ({
  ...familyColumns(crop),
  family_id: crop.familyId,
  scientific_name: crop.scientificName ?? '',
  border_distance_cm: crop.borderDistanceCm,
  living_mulch_enabled: crop.livingMulchEnabled ?? false,
  moon_preference: crop.moonPreference ?? 'any',
  formats: crop.formats ?? [],
});

export const cultivarColumns = (cultivar: PlantCultivar): ReferenceRow => ({
  id: cultivar.id,
  version: cultivar.version,
  name: cultivar.name,
  notes: cultivar.notes,
  crop_id: cultivar.cropId,
  plant_spacing_cm: cultivar.plantSpacingCm ?? null,
  row_spacing_cm: cultivar.rowSpacingCm ?? null,
  border_distance_cm: cultivar.borderDistanceCm ?? null,
  living_mulch_enabled: cultivar.livingMulchEnabled ?? null,
  moon_preference: cultivar.moonPreference ?? null,
  formats: cultivar.formats ?? [],
  photo_path: cultivar.photoPath ?? null,
});

/** The entries a reference field may name, under their column names: crops, cultivars or calendars. */
export function referencedRows(references: ReferenceTablesWithCrops, table: ReferencedTable): readonly ReferenceRow[] {
  if (table === 'crops') return references.plantCatalogue.crops.map(cropColumns);
  if (table === 'plant_cultivars') return (references.plantCatalogue.cultivars ?? []).map(cultivarColumns);
  return references.calendar_profiles;
}
