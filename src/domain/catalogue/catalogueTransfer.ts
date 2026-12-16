/*
 * The catalogue file an administrator exports and imports: its shape, the check a chosen file
 * passes before it is sent, and its name. Production is the source: the file is exported there
 * and imported into local or dev, where the database replaces the catalogue and keeps
 * production's ids. The format number is 3 here and in the database, and both refuse any other.
 * See docs/catalogues.md, "Source of truth and transfer".
 */

import { isoDay } from '@/domain/calendar/days';
import { storageError } from '@/shared/errors/gardenErrors';

// The format this app and its database write and read.
const CATALOGUE_FORMAT_VERSION = 3;

export type CatalogueRow = Readonly<Record<string, unknown>>;

export type CatalogueExport = {
  readonly format: 'myco-catalogue';
  readonly formatVersion: typeof CATALOGUE_FORMAT_VERSION;
  readonly exportedAt: string;
  /** The newest migration of the exporting database, or null where migrations were applied by hand. */
  readonly schemaVersion: string | null;
  readonly tables: Readonly<Record<string, readonly CatalogueRow[]>>;
};

export type CatalogueFileSummary = {
  readonly exportedAt: string;
  readonly schemaVersion: string | null;
  readonly tables: number;
  readonly rows: number;
};

export type CatalogueImportResult = {
  readonly tables: Readonly<Record<string, number>>;
  readonly ignoredColumns: Readonly<Record<string, readonly string[]>>;
  readonly missingTables: readonly string[];
};

export function parseCatalogueFile(text: string): CatalogueExport {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    data = null;
  }
  const candidate = data as Partial<CatalogueExport> | null;
  const tables = candidate?.tables;
  if (
    !candidate ||
    typeof candidate !== 'object' ||
    candidate.format !== 'myco-catalogue' ||
    candidate.formatVersion !== CATALOGUE_FORMAT_VERSION ||
    typeof candidate.exportedAt !== 'string' ||
    (typeof candidate.schemaVersion !== 'string' && candidate.schemaVersion !== null) ||
    !tables ||
    typeof tables !== 'object' ||
    Array.isArray(tables) ||
    !Object.values(tables).every(
      (rows) => Array.isArray(rows) && rows.every((row) => row && typeof row === 'object' && !Array.isArray(row)),
    )
  ) {
    throw storageError('catalogueTransfer.invalidFile');
  }
  return candidate as CatalogueExport;
}

export function summarizeCatalogue(data: CatalogueExport): CatalogueFileSummary {
  const tables = Object.values(data.tables);
  return {
    exportedAt: data.exportedAt,
    schemaVersion: data.schemaVersion,
    tables: tables.length,
    rows: tables.reduce((total, rows) => total + rows.length, 0),
  };
}

export const importedRows = (result: CatalogueImportResult): number =>
  Object.values(result.tables).reduce((total, rows) => total + rows, 0);

export function catalogueFileName(exportedAt: string): string {
  const date = /^\d{4}-\d{2}-\d{2}/.exec(exportedAt)?.[0] ?? isoDay(new Date());
  return `myco-catalogue-${date}.json`;
}
