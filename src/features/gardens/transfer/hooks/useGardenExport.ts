/*
 * Exports a garden to a file the browser downloads, named after the garden and the day, and says
 * which file it was and how many photos it lacks. See docs/saved-gardens.md, "Moving a garden".
 */

import { useState } from 'react';

import { gardenFileName } from '@/domain/gardens/gardenTransfer';
import { exportGarden } from '@/features/gardens/transfer/api/gardenTransferRepository';
import type { DataError } from '@/shared/errors/dataError';
import { downloadJson } from '@/shared/files/downloadFile';
import { useSave } from '@/shared/hooks/useSave';
import { localDay } from '@/shared/units/days';

/** The garden an export reads. */
export type ExportScope = {
  readonly garden: { readonly id: string; readonly name: string };
  /** Runs the export once the garden's changes are saved, and holds the screen meanwhile. */
  readonly onExport: (action: () => Promise<void>) => Promise<void>;
};

export type GardenExport = {
  /** Exports the garden. Never rejects. */
  readonly start: () => void;
  readonly pending: boolean;
  readonly failure: DataError | undefined;
  /** What the last export wrote: the file, and how many photos were not found. */
  readonly exported: { readonly file: string; readonly photosLeftOut: number } | undefined;
};

export function useGardenExport({ garden, onExport }: ExportScope): GardenExport {
  const [exported, setExported] = useState<GardenExport['exported']>();
  const { run, pending, failure } = useSave<void, void>({
    name: 'garden export',
    save: () =>
      onExport(async () => {
        const { text, photosLeftOut } = await exportGarden(garden.id);
        const file = gardenFileName(garden.name, localDay());
        downloadJson(file, text);
        setExported({ file, photosLeftOut });
      }),
  });
  function start() {
    setExported(undefined);
    void run();
  }
  return { start, pending, failure, exported };
}
