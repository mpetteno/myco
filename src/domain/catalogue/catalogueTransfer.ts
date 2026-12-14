import { isoDay } from '@/domain/calendar/days';
import { storageError } from '@/shared/errors/gardenErrors';

// Moves the catalogue between environments as one JSON file. Production is the
// source: an administrator exports there and imports into local or dev, where
// the database function replaces the catalogue and keeps production's IDs.
export type CatalogueRow = Record<string, unknown>;
export type CatalogueExport = {
  format: 'myco-catalogue';
  formatVersion: 2;
  exportedAt: string;
  schemaVersion: string | null;
  tables: Record<string, CatalogueRow[]>;
};
export type CatalogueFileSummary = { exportedAt: string; schemaVersion: string | null; tables: number; rows: number };
export type CatalogueImportResult = {
  tables: Record<string, number>;
  ignoredColumns: Record<string, string[]>;
  missingTables: string[];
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
    candidate.formatVersion !== 2 ||
    typeof candidate.exportedAt !== 'string' ||
    !tables ||
    typeof tables !== 'object' ||
    Array.isArray(tables) ||
    !Object.values(tables).every(
      (rows) => Array.isArray(rows) && rows.every((row) => row && typeof row === 'object' && !Array.isArray(row)),
    )
  ) {
    throw storageError('catalogueTransfer.invalidFile');
  }
  return { ...candidate, schemaVersion: candidate.schemaVersion ?? null } as CatalogueExport;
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
