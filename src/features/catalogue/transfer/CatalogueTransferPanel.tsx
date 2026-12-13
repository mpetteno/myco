import { useEffect, useId, useRef, useState } from 'react';

import {
  catalogueFileName,
  importedRows,
  parseCatalogueFile,
  summarizeCatalogue,
} from '@/domain/catalogue/catalogueTransfer';
import type { CatalogueExport, CatalogueFileSummary } from '@/domain/catalogue/catalogueTransfer';
import { storageErrorText } from '@/shared/errors/gardenErrors';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { Sheet } from '@/shared/ui/Sheet';

import {
  catalogueImportEnabled,
  catalogueTransferError,
  exportCatalogue,
  importCatalogue,
} from './catalogueTransferRepository';

type Pending = { data: CatalogueExport; summary: CatalogueFileSummary };

// Administrator tools to copy the catalogue from production into local or dev.
export function CatalogueTransferPanel({ onImported }: { onImported: () => void }) {
  const { t, locale } = useI18n();
  const [importEnabled, setImportEnabled] = useState<boolean>();
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [pending, setPending] = useState<Pending>();
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [dialogError, setDialogError] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);
  const exportHeading = useId();
  const importHeading = useId();
  const message = (problem: unknown) => storageErrorText(catalogueTransferError(problem), t);
  const date = (value: string) => {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime())
      ? value
      : parsed.toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' });
  };

  useEffect(() => {
    let alive = true;
    catalogueImportEnabled().then(
      (enabled) => {
        if (alive) setImportEnabled(enabled);
      },
      () => {
        if (alive) setImportEnabled(false);
      },
    );
    return () => {
      alive = false;
    };
  }, []);

  async function download() {
    setExporting(true);
    setError('');
    setStatus('');
    try {
      const data = await exportCatalogue();
      const file = catalogueFileName(data.exportedAt);
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
      link.download = file;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 0);
      setStatus(t('catalogueTransfer.exported', { file }));
    } catch (problem) {
      setError(message(problem));
    } finally {
      setExporting(false);
    }
  }

  async function choose(file: File | undefined) {
    if (!file) return;
    setError('');
    setStatus('');
    setDialogError('');
    try {
      const data = parseCatalogueFile(await file.text());
      setPending({ data, summary: summarizeCatalogue(data) });
    } catch (problem) {
      setError(message(problem));
    } finally {
      if (fileInput.current) fileInput.current.value = '';
    }
  }

  async function replace() {
    if (!pending || importing) return;
    setImporting(true);
    setDialogError('');
    try {
      const result = await importCatalogue(pending.data);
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
      setPending(undefined);
      setStatus(
        [t('catalogueTransfer.imported', { rows: importedRows(result).toLocaleString(locale) }), ...notes].join(' '),
      );
      onImported();
    } catch (problem) {
      setDialogError(message(problem));
    } finally {
      setImporting(false);
    }
  }

  return (
    <div className="space-y-6">
      <section aria-labelledby={exportHeading} className="space-y-3">
        <h3 id={exportHeading} className="font-semibold">
          {t('catalogueTransfer.exportTitle')}
        </h3>
        <p className="text-sm text-stone-600 dark:text-stone-400">{t('catalogueTransfer.exportHelp')}</p>
        <Button type="button" width="auto" disabled={exporting} onClick={() => void download()}>
          {t(exporting ? 'catalogueTransfer.exporting' : 'catalogueTransfer.export')}
        </Button>
      </section>
      <section aria-labelledby={importHeading} className="space-y-3">
        <h3 id={importHeading} className="font-semibold">
          {t('catalogueTransfer.importTitle')}
        </h3>
        {importEnabled === false && (
          <p className="text-sm text-stone-600 dark:text-stone-400">{t('catalogueTransfer.importOff')}</p>
        )}
        {importEnabled && (
          <>
            <p className="text-sm text-stone-600 dark:text-stone-400">{t('catalogueTransfer.importHelp')}</p>
            <input
              ref={fileInput}
              hidden
              type="file"
              accept="application/json,.json"
              aria-label={t('catalogueTransfer.choose')}
              onChange={(event) => void choose(event.target.files?.[0])}
            />
            <Button
              type="button"
              variant="secondary"
              width="auto"
              disabled={importing}
              onClick={() => fileInput.current?.click()}
            >
              {t('catalogueTransfer.choose')}
            </Button>
          </>
        )}
      </section>
      <p role="status" className="text-sm empty:hidden">
        {status}
      </p>
      <p role="alert" className="text-sm text-red-700 empty:hidden dark:text-red-400">
        {error}
      </p>
      {pending && (
        <Sheet
          title={t('catalogueTransfer.confirmTitle')}
          dismissible={!importing}
          onClose={() => setPending(undefined)}
        >
          <div className="space-y-4">
            <p>{t('catalogueTransfer.confirmDescription')}</p>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
              <dt className="text-stone-600 dark:text-stone-400">{t('catalogueTransfer.fileExported')}</dt>
              <dd>{date(pending.summary.exportedAt)}</dd>
              <dt className="text-stone-600 dark:text-stone-400">{t('catalogueTransfer.fileSchema')}</dt>
              <dd>{pending.summary.schemaVersion ?? t('catalogueTransfer.unknownSchema')}</dd>
              <dt className="text-stone-600 dark:text-stone-400">{t('catalogueTransfer.fileRows')}</dt>
              <dd>
                {t('catalogueTransfer.fileRowsValue', {
                  rows: pending.summary.rows.toLocaleString(locale),
                  tables: pending.summary.tables,
                })}
              </dd>
            </dl>
            <p role="alert" className="text-sm text-red-700 empty:hidden dark:text-red-400">
              {dialogError}
            </p>
            <Button type="button" variant="danger" disabled={importing} onClick={() => void replace()}>
              {t(importing ? 'catalogueTransfer.importing' : 'catalogueTransfer.confirm')}
            </Button>
            <Button type="button" variant="secondary" disabled={importing} onClick={() => setPending(undefined)}>
              {t('catalogueTransfer.cancel')}
            </Button>
          </div>
        </Sheet>
      )}
    </div>
  );
}
