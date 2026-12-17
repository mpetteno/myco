/*
 * Imports a catalogue export the person chose: the file is read and checked first, a
 * confirmation then shows what it holds, and the import replaces the catalogue. The catalogue's
 * Export and import section uses it, and so does the form for a new garden when no region has a
 * planting calendar. See docs/catalogues.md, "Source of truth and transfer".
 */

import { useState } from 'react';

import { importedRows, parseCatalogueFile, summarizeCatalogue } from '@/domain/catalogue/catalogueTransfer';
import type { CatalogueExport, CatalogueFileSummary } from '@/domain/catalogue/catalogueTransfer';
import { importCatalogue } from '@/features/catalogue/transfer/api/catalogueTransferRepository';
import { useCatalogueImport } from '@/features/catalogue/transfer/hooks/useCatalogueImport';
import type { CatalogueImportState } from '@/features/catalogue/transfer/hooks/useCatalogueImport';
import { errorText } from '@/shared/errors/dataError';
import { useI18n } from '@/shared/i18n/I18nProvider';

export type CatalogueFileImportOptions = {
  /** Hears what the import did, and '' when a new file is chosen. */
  readonly onStatus: (text: string) => void;
  /** Hears why a file was refused, and '' when a new file is chosen. */
  readonly onError: (text: string) => void;
  /** Hears that an import replaced the catalogue. */
  readonly onImported?: () => void;
};

export type CatalogueFileImport = {
  /** Whether this environment accepts an import. */
  readonly state: CatalogueImportState;
  /** What the chosen file holds, while the confirmation asks; none before a file is checked. */
  readonly summary: CatalogueFileSummary | undefined;
  /** Reads and checks a chosen file, then asks for the confirmation. Never rejects. */
  readonly choose: (file: File | undefined) => Promise<void>;
  /** Replaces the catalogue with the checked file. Rejects when the import failed: the confirmation shows why. */
  readonly confirm: () => Promise<void>;
  /** Drops the checked file without importing it. */
  readonly cancel: () => void;
};

type Checked = { data: CatalogueExport; summary: CatalogueFileSummary };

export function useCatalogueFileImport({
  onStatus,
  onError,
  onImported,
}: CatalogueFileImportOptions): CatalogueFileImport {
  const { t, locale } = useI18n();
  const [state, imported] = useCatalogueImport();
  const [checked, setChecked] = useState<Checked>();
  const message = (problem: unknown) => errorText(problem, t);

  async function choose(file: File | undefined) {
    if (!file) return;
    onError('');
    onStatus('');
    // A file that cannot be read, or is no catalogue export, is refused here.
    await file
      .text()
      .then((text) => {
        const data = parseCatalogueFile(text);
        setChecked({ data, summary: summarizeCatalogue(data) });
      })
      .catch((problem: unknown) => onError(message(problem)));
  }

  async function confirm() {
    if (!checked) return;
    const result = await importCatalogue(checked.data);
    const notes = [
      Object.keys(result.ignoredColumns).length > 0 &&
        t('catalogueTransfer.skippedColumns', {
          columns: Object.entries(result.ignoredColumns)
            .map(([table, columns]) => `${table} (${columns.join(', ')})`)
            .join('; '),
        }),
      result.missingTables.length > 0 &&
        t('catalogueTransfer.missingTables', { tables: result.missingTables.join(', ') }),
    ].filter(Boolean);
    // A successful import turns import off in the database, and the catalogue is read again
    // while the confirmation is still busy. A read that fails is said after what was imported.
    const unread = await imported().then(
      () => '',
      (problem: unknown) => message(problem),
    );
    setChecked(undefined);
    onStatus(
      [t('catalogueTransfer.imported', { rows: importedRows(result).toLocaleString(locale) }), ...notes, unread]
        .filter(Boolean)
        .join(' '),
    );
    onImported?.();
  }

  return { state, summary: checked?.summary, choose, confirm, cancel: () => setChecked(undefined) };
}
