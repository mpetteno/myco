/*
 * The catalogue file an administrator exports and imports: its shape, the check a chosen file
 * passes before it is sent, and its name. Production is the source: the file is exported there
 * and imported into local or dev, where the database replaces the catalogue and keeps
 * production's ids. The format number is 3 here and in the database, and both refuse any other.
 * See docs/catalogues.md, "Source of truth and transfer".
 */

import { dataError } from '@/shared/errors/dataError';
import { isObject } from '@/shared/types/isObject';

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
  if (!isCatalogueExport(data)) throw dataError('catalogueTransfer.invalidFile');
  return data;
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

export function catalogueFileName(exportedAt: string, today: string): string {
  const date = /^\d{4}-\d{2}-\d{2}/.exec(exportedAt)?.[0] ?? today;
  return `myco-catalogue-${date}.json`;
}

// A file in this app's format: its header, and tables that each hold a list of rows.
function isCatalogueExport(value: unknown): value is CatalogueExport {
  return (
    isObject(value) &&
    value.format === 'myco-catalogue' &&
    value.formatVersion === CATALOGUE_FORMAT_VERSION &&
    typeof value.exportedAt === 'string' &&
    (typeof value.schemaVersion === 'string' || value.schemaVersion === null) &&
    isObject(value.tables) &&
    Object.values(value.tables).every((rows) => Array.isArray(rows) && rows.every((row) => isObject(row)))
  );
}
