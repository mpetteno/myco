import type { CatalogueFileSummary } from '@/domain/catalogue/catalogueTransfer';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { mutedText } from '@/shared/ui/classNames';
import { ErrorText } from '@/shared/ui/ErrorText';
import { Sheet } from '@/shared/ui/Sheet';

type Props = {
  summary: CatalogueFileSummary;
  importing: boolean;
  error: string;
  onConfirm: () => void;
  onCancel: () => void;
};

/** Asks before a chosen catalogue file replaces the catalogue, and shows what the file holds. */
export function CatalogueImportDialog({ summary, importing, error, onConfirm, onCancel }: Props) {
  const { t, locale } = useI18n();
  return (
    <Sheet title={t('catalogueTransfer.confirmTitle')} dismissible={!importing} onClose={onCancel}>
      <div className="space-y-4">
        <p>{t('catalogueTransfer.confirmDescription')}</p>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
          <dt className={mutedText}>{t('catalogueTransfer.fileExported')}</dt>
          <dd>{exportDate(summary.exportedAt, locale)}</dd>
          <dt className={mutedText}>{t('catalogueTransfer.fileSchema')}</dt>
          <dd>{summary.schemaVersion ?? t('catalogueTransfer.unknownSchema')}</dd>
          <dt className={mutedText}>{t('catalogueTransfer.fileRows')}</dt>
          <dd>
            {t('catalogueTransfer.fileRowsValue', {
              rows: summary.rows.toLocaleString(locale),
              tables: summary.tables,
            })}
          </dd>
        </dl>
        <ErrorText role="alert">{error}</ErrorText>
        <Button type="button" variant="danger" disabled={importing} onClick={onConfirm}>
          {t(importing ? 'catalogueTransfer.importing' : 'catalogueTransfer.confirm')}
        </Button>
        <Button type="button" variant="secondary" disabled={importing} onClick={onCancel}>
          {t('catalogueTransfer.cancel')}
        </Button>
      </div>
    </Sheet>
  );
}

// The export time in the reader's language, or the text as written when it is not a date.
function exportDate(value: string, locale: string): string {
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime())
    ? value
    : parsed.toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' });
}
