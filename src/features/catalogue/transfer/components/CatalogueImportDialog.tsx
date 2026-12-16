import type { CatalogueFileSummary } from '@/domain/catalogue/catalogueTransfer';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { mutedText } from '@/shared/ui/classNames';
import { ConfirmSheet } from '@/shared/ui/ConfirmSheet';

type Props = {
  summary: CatalogueFileSummary;
  /** Replaces the catalogue. Rejects when the import failed. */
  onConfirm: () => Promise<void>;
  onCancel: () => void;
};

/** Asks before a chosen catalogue file replaces the catalogue, and shows what the file holds. */
export function CatalogueImportDialog({ summary, onConfirm, onCancel }: Props) {
  const { t, locale } = useI18n();
  return (
    <ConfirmSheet
      title={t('catalogueTransfer.confirmTitle')}
      actionLabel={t('catalogueTransfer.confirm')}
      busyLabel={t('catalogueTransfer.importing')}
      cancelLabel={t('catalogueTransfer.cancel')}
      onConfirm={onConfirm}
      onCancel={onCancel}
    >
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
    </ConfirmSheet>
  );
}

// The export time in the reader's language, or the text as written when it is not a date.
function exportDate(value: string, locale: string): string {
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime())
    ? value
    : parsed.toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' });
}
