/*
 * The stand-in for referenceRepository in the UI tests: the reference rows are the fixture's
 * `references` (or what `referenceLoad` answers), and a save is logged in `writes` and kept
 * among those rows, a cultivar's in the fixture's `catalogue`; `losing('saveCatalogueEntry')`
 * loses the answer of the next one.
 */

import type { PlantCatalogue, PlantCultivar } from '@/domain/catalogue/catalogue';
import type { ReferenceRow } from '@/domain/catalogue/referenceTables';
import { catalogueTexts } from '@/features/catalogue/api/catalogueErrors';
import type * as Real from '@/features/catalogue/reference/api/referenceRepository';
import { toDataError } from '@/shared/errors/dataError';
import type { Mutable } from '@/shared/types/mutable';

import { wordedBy } from './failures';
import { answer, catalogueWrite, clone, fixture, noteRead, offline, savedRevision, standsInFor } from './fixture';

const noReferences = {
  plant_guidance: [],
  plant_depths: [],
  calendar_profiles: [],
  calendar_coverage: [],
  plant_calendar_entries: [],
  rotation_rules: [],
  care_rules: [],
  mulch_categories: [],
  calendar_windows: [],
} satisfies Awaited<ReturnType<typeof Real.loadReferenceTables>>;

export const loadReferenceTables: typeof Real.loadReferenceTables = async () => {
  noteRead('reference');
  const data = fixture();
  if (data.referenceLoadError) throw toDataError(offline, catalogueTexts);
  if (data.referenceLoad) return (await data.referenceLoad()) as Awaited<ReturnType<typeof Real.loadReferenceTables>>;
  return clone(data.references ?? noReferences);
};

/** The care rules the catalogue holds as first written: those a garden's care and marks may name. */
export const catalogueCareRules = () => (fixture().references?.care_rules ?? []).filter((rule) => !rule.replaces_id);

export const saveReference: typeof Real.saveReference = async (table, details, current, created) => {
  const mapError = wordedBy(catalogueTexts);
  await catalogueWrite({ table, details, current, created }, mapError);
  const stored = fixture().references as Record<string, { id: string; version: number }[]> | undefined;
  const rows = stored?.[table];
  // A new row an earlier press wrote is written over, as the database takes it (createdBefore).
  const base = current ?? rows?.find((row) => row.id === created);
  const saved = { ...details, ...savedRevision(base, created ?? 'new-reference') };
  const row = table === 'plant_cultivars' ? keepCultivar({ ...current, ...saved }) : saved;
  // What the next read answers: the saved row in place of the one it replaces.
  if (table !== 'plant_cultivars' && stored && rows)
    stored[table] = [...rows.filter((item) => item.id !== saved.id), saved];
  answer('saveCatalogueEntry', mapError);
  return row;
};

// A cultivar is read with the plant catalogue: what the next read answers is the saved one there,
// in the order of the names, under the app's names. The row the save answers stays as it is.
function keepCultivar(row: ReferenceRow): ReferenceRow {
  const catalogue = fixture().catalogue as Mutable<PlantCatalogue> | undefined;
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
    formats: value('formats') ?? [],
    photoPath: value('photo_path'),
  };
  catalogue.cultivars = [...(catalogue.cultivars ?? []).filter((item) => item.id !== row.id), cultivar].sort((a, b) =>
    a.name.localeCompare(b.name),
  );
  return row;
}

standsInFor<typeof Real>({ loadReferenceTables, saveReference });
