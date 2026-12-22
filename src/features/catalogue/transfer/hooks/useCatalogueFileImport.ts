/*
 * Imports a catalogue export the person chose: the file is read and checked first, a
 * confirmation then shows what it holds, and the import replaces the catalogue. The catalogue's
 * Export and import section uses it, and so does the form for a new garden when no region has a
 * planting calendar. See docs/catalogues.md, "Source of truth and transfer".
 */

import { useState } from 'react';

import { importedRows, parseCatalogueFile, summarizeCatalogue } from '@/domain/catalogue/catalogueTransfer';
import type {
  CatalogueExport,
  CatalogueFileSummary,
  CatalogueImportResult,
} from '@/domain/catalogue/catalogueTransfer';
import { importCatalogue } from '@/features/catalogue/transfer/api/catalogueTransferRepository';
import { useCatalogueImport } from '@/features/catalogue/transfer/hooks/useCatalogueImport';
import type { CatalogueImportState } from '@/features/catalogue/transfer/hooks/useCatalogueImport';
import { errorText, toDataError } from '@/shared/errors/dataError';
import type { DataError } from '@/shared/errors/dataError';
import type { Translator } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';

export type CatalogueFileImportOptions = {
  /** Hears that a new file was chosen, which takes away what the screen said before. */
  readonly onChoose?: () => void;
  /** Hears that an import replaced the catalogue. */
  readonly onImported?: () => void;
};

export type CatalogueFileImport = {
  /** Whether this environment accepts an import. */
  readonly state: CatalogueImportState;
  /** What the chosen file holds, while the confirmation asks; none before a file is checked. */
  readonly summary: CatalogueFileSummary | undefined;
  /** What the last import did, in the reader's language; empty before one. */
  readonly status: string;
  /** Why the last chosen file was refused, in the reader's language; empty when none was. */
  readonly error: string;
  /** Reads and checks a chosen file, then asks for the confirmation. Never rejects. */
  readonly choose: (file: File | undefined) => Promise<void>;
  /** Replaces the catalogue with the checked file. Rejects when the import failed: the confirmation shows why. */
  readonly confirm: () => Promise<void>;
  /** Drops the checked file without importing it. */
  readonly cancel: () => void;
  /** Takes away what the last file and import said. */
  readonly clear: () => void;
};

type Checked = { data: CatalogueExport; summary: CatalogueFileSummary };

// What the last file or import said: why the file was refused, or what the import wrote and
// why the catalogue was not read again after it.
type Said =
  | { readonly refusal: DataError }
  | { readonly result: CatalogueImportResult; readonly unread: DataError | undefined }
  | undefined;

export function useCatalogueFileImport({ onChoose, onImported }: CatalogueFileImportOptions = {}): CatalogueFileImport {
  const { t, locale } = useI18n();
  const [state, imported] = useCatalogueImport();
  const [checked, setChecked] = useState<Checked>();
  const [said, setSaid] = useState<Said>();

  async function choose(file: File | undefined) {
    if (!file) return;
    setSaid(undefined);
    onChoose?.();
    // A file that cannot be read, or is no catalogue export, is refused here.
    await file
      .text()
      .then((text) => {
        const data = parseCatalogueFile(text);
        setChecked({ data, summary: summarizeCatalogue(data) });
      })
      .catch((problem: unknown) => setSaid({ refusal: toDataError(problem) }));
  }

  async function confirm() {
    if (!checked) return;
    const result = await importCatalogue(checked.data);
    // A successful import turns import off in the database, and the catalogue is read again
    // while the confirmation is still busy. A read that fails is said after what was imported.
    const unread = await imported().then(
      () => undefined,
      (problem: unknown) => toDataError(problem),
    );
    setChecked(undefined);
    setSaid({ result, unread });
    onImported?.();
  }

  return {
    state,
    summary: checked?.summary,
    status: said && 'result' in said ? importedText(said.result, said.unread, { t, locale }) : '',
    error: said && 'refusal' in said ? errorText(said.refusal, t) : '',
    choose,
    confirm,
    cancel: () => setChecked(undefined),
    clear: () => setSaid(undefined),
  };
}

// What an import wrote, what it left out, and why the catalogue was not read again after it.
function importedText(
  result: CatalogueImportResult,
  unread: DataError | undefined,
  { t, locale }: { t: Translator; locale: string },
): string {
  const notes = [
    Object.keys(result.ignoredColumns).length > 0 &&
      t('catalogueTransfer.skippedColumns', {
        columns: Object.entries(result.ignoredColumns)
          .map(([table, columns]) => `${table} (${columns.join(', ')})`)
          .join('; '),
      }),
    result.missingTables.length > 0 &&
      t('catalogueTransfer.missingTables', { tables: result.missingTables.join(', ') }),
  ];
  return [
    t('catalogueTransfer.imported', { rows: importedRows(result).toLocaleString(locale) }),
    ...notes,
    unread && errorText(unread, t),
  ]
    .filter(Boolean)
    .join(' ');
}
