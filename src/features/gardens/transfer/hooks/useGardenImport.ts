/*
 * Imports a garden from a file the person chose: the file is read and checked first, a
 * confirmation then shows what it holds and which of its entries the catalogue lacks, and the
 * import makes a new garden of theirs. The new garden's id is kept until the import succeeds, so
 * the same file sent again after a lost answer makes one garden, not two. See
 * docs/saved-gardens.md, "Moving a garden".
 */

import { useState } from 'react';

import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import {
  MAX_GARDEN_FILE_BYTES,
  missingEntries,
  parseGardenFile,
  summarizeGardenFile,
} from '@/domain/gardens/gardenTransfer';
import type { GardenFile, GardenFileSummary } from '@/domain/gardens/gardenTransfer';
import { loadCoveredRegions } from '@/features/gardens/api/gardenRepository';
import { importGarden, loadCatalogueIds } from '@/features/gardens/transfer/api/gardenTransferRepository';
import { dataError } from '@/shared/errors/dataError';
import type { DataError } from '@/shared/errors/dataError';
import { useSave } from '@/shared/hooks/useSave';

/** What the confirmation shows of a checked file: what it holds, and the entries this catalogue lacks. */
export type CheckedGarden = { readonly summary: GardenFileSummary; readonly missing: readonly string[] };

export type GardenImport = {
  /** A chosen file is being read. */
  readonly reading: boolean;
  /** The checked file, while the confirmation asks; none before a file is checked. */
  readonly checked: CheckedGarden | undefined;
  /** Why the last chosen file was refused. */
  readonly failure: DataError | undefined;
  /** Reads and checks a chosen file, then asks for the confirmation. Never rejects. */
  readonly choose: (file: File | undefined) => Promise<void>;
  /** Makes the garden and hands it on. Rejects when the import failed: the confirmation shows why. */
  readonly confirm: () => Promise<void>;
  /** Drops the checked file without importing it. */
  readonly cancel: () => void;
};

export function useGardenImport(onImported: (garden: SavedGarden) => void): GardenImport {
  const [checked, setChecked] = useState<CheckedGarden & { readonly file: GardenFile }>();
  const reading = useSave<File, CheckedGarden & { readonly file: GardenFile }>({
    name: 'garden file',
    save: checkFile,
  });
  const importing = useSave<GardenFile, SavedGarden>({
    name: 'garden import',
    requestIds: 1,
    // An export is known by its moment: the file itself would be a key of many megabytes.
    key: (file) => `${file.exportedAt} ${file.garden.name}`,
    save: (file, [id]) => importGarden(id, file),
  });
  async function choose(file: File | undefined) {
    if (!file) return;
    const outcome = await reading.run(file);
    if (outcome.status === 'saved') setChecked(outcome.result);
  }
  async function confirm() {
    if (!checked) return;
    const outcome = await importing.run(checked.file);
    if (outcome.status === 'failed') throw outcome.failure;
    if (outcome.status === 'saved') onImported(outcome.result);
  }
  return {
    reading: reading.pending,
    checked,
    failure: reading.failure,
    choose,
    confirm,
    cancel: () => setChecked(undefined),
  };
}

// Reads the file and compares it with this catalogue. A region without a planting calendar is
// refused here, as the database refuses it: no garden can be there.
async function checkFile(chosen: File): Promise<CheckedGarden & { readonly file: GardenFile }> {
  if (chosen.size > MAX_GARDEN_FILE_BYTES) throw dataError('gardenTransfer.tooLarge');
  const file = parseGardenFile(await textOf(chosen));
  const [regions, known] = await Promise.all([loadCoveredRegions(), loadCatalogueIds()]);
  if (!regions.some((region) => region === file.garden.location.regionCode))
    throw dataError('gardenTransfer.notCovered');
  return { file, summary: summarizeGardenFile(file), missing: missingEntries(file, known) };
}

async function textOf(file: File): Promise<string> {
  try {
    return await file.text();
  } catch {
    // The device could not read it, as when the file was moved since it was chosen.
    throw dataError('gardenTransfer.unreadable');
  }
}
