/*
 * The stand-in for referenceRepository in the UI tests: the reference rows are the fixture's
 * `references` (or what `referenceLoad` answers), a save is logged in `writes` and kept among
 * those rows, a variety's in the fixture's `catalogue`, and removing a cultivar goes through the
 * catalogue removal stand-in.
 */

import type { Catalogue, PlantCultivar } from '@/domain/catalogue/catalogue';
import type { ReferenceRow } from '@/domain/catalogue/referenceModel';
import { catalogueTexts } from '@/features/catalogue/api/catalogueErrors';
import type * as Real from '@/features/catalogue/reference/api/referenceRepository';
import { toDataError } from '@/shared/errors/dataError';
import type { Mutable } from '@/shared/types/mutable';

import { removeCatalogueEntry } from './catalogueRemovalRepository';
import { wordedBy } from './failures';
import { catalogueWrite, clone, fixture, noteRead, offline, savedRevision, standsInFor } from './fixture';

const noReferences = {
  plant_guidance: [],
  plant_depths: [],
  calendar_profiles: [],
  calendar_coverage: [],
  plant_calendar_entries: [],
  rotation_rules: [],
  mulch_categories: [],
  calendar_windows: [],
} satisfies Awaited<ReturnType<typeof Real.loadReferenceData>>;

export const loadReferenceData: typeof Real.loadReferenceData = async () => {
  noteRead('reference');
  const data = fixture();
  if (data.referenceLoadError) throw toDataError(offline, catalogueTexts);
  if (data.referenceLoad) return (await data.referenceLoad()) as Awaited<ReturnType<typeof Real.loadReferenceData>>;
  return clone(data.references ?? noReferences);
};

export const saveReference: typeof Real.saveReference = async (table, details, current) => {
  await catalogueWrite({ table, details, current }, wordedBy(catalogueTexts));
  const saved = { ...details, ...savedRevision(current, 'new-reference') };
  if (table === 'plant_cultivars') return keepCultivar({ ...current, ...saved });
  const stored = fixture().references as Record<string, { id: string }[]> | undefined;
  const rows = stored?.[table];
  // What the next read answers: the saved row in place of the one it replaces.
  if (stored && rows) stored[table] = [...rows.filter((row) => row.id !== saved.id), saved];
  return saved;
};

// A variety is read with the plant catalogue: what the next read answers is the saved one there,
// in the order of the names, under the app's names. The row the save answers stays as it is.
function keepCultivar(row: ReferenceRow): ReferenceRow {
  const catalogue = fixture().catalogue as Mutable<Catalogue> | undefined;
  if (!catalogue) return row;
  const value = (column: string) => (row[column] ?? null) as never;
  const cultivar: PlantCultivar = {
    id: row.id,
    version: row.version,
    name: value('name'),
    notes: value('notes') ?? '',
    cropId: value('crop_id'),
    plantSpacingCm: value('plant_spacing_cm'),
    rowSpacingCm: value('row_spacing_cm'),
    borderDistanceCm: value('border_distance_cm'),
    livingMulchEnabled: value('living_mulch_enabled'),
    moonPreference: value('moon_preference'),
    photoPath: value('photo_path'),
  };
  catalogue.cultivars = [...(catalogue.cultivars ?? []).filter((item) => item.id !== row.id), cultivar].sort((a, b) =>
    a.name.localeCompare(b.name),
  );
  return row;
}

export const removeCultivar: typeof Real.removeCultivar = (current) => removeCatalogueEntry('cultivar', current);

standsInFor<typeof Real>({ loadReferenceData, saveReference, removeCultivar });
