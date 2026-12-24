/*
 * The stand-in for gardenTransferRepository in the UI tests: an export is the fixture's
 * `gardenExport`, an import is logged in `gardenImports` and adds its garden to `gardens`, and the
 * catalogue lacks what `catalogueIds` leaves out. A file is read and checked by the real code.
 */

import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import { validGardenLocation } from '@/domain/gardens/gardenLocation';
import { gardenExportTexts, gardenImportTexts } from '@/features/gardens/transfer/api/gardenTransferErrors';
import type * as Real from '@/features/gardens/transfer/api/gardenTransferRepository';

import { wordedBy } from './failures';
import { clone, fixture, logTo, passGate, standsInFor } from './fixture';

export const exportGarden: typeof Real.exportGarden = async (gardenId) => {
  logTo('gardenExports', gardenId);
  await passGate(fixture().gardenExportWait, wordedBy(gardenExportTexts));
  return fixture().gardenExport ?? { text: '{}', photosLeftOut: 0 };
};

export const importGarden: typeof Real.importGarden = async (id, file) => {
  logTo('gardenImports', { id, name: file.garden.name });
  await passGate(fixture().gardenImportWait, wordedBy(gardenImportTexts));
  const location = file.garden.location;
  const garden: SavedGarden = {
    id,
    ownerId: 'owner-a',
    name: file.garden.name,
    dimensions: { widthCm: 500, lengthCm: 500 },
    beds: [],
    version: 1,
    updatedAt: '2026-11-24',
    ...(validGardenLocation(location) ? { location } : {}),
  };
  const data = fixture();
  data.gardens = [...(data.gardens ?? []), garden];
  return clone(garden);
};

export const loadCatalogueIds: typeof Real.loadCatalogueIds = async () => {
  const known = fixture().catalogueIds ?? {};
  return {
    crops: new Set(known.crops),
    cultivars: new Set(known.cultivars),
    mulches: new Set(known.mulches),
    mixtures: new Set(known.mixtures),
  };
};

standsInFor<typeof Real>({ exportGarden, importGarden, loadCatalogueIds });
