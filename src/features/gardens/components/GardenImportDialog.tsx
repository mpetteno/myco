import type { CheckedGarden } from '@/features/gardens/hooks/useGardenImport';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { formatList } from '@/shared/i18n/lists';
import { ConfirmSheet } from '@/shared/ui/ConfirmSheet';
import { ValueList } from '@/shared/ui/ValueList';
import { formatInstantDay } from '@/shared/units/days';

type Props = {
  checked: CheckedGarden;
  /** Makes the garden and opens it. Rejects when the import failed. */
  onConfirm: () => Promise<void>;
  onCancel: () => void;
};

/** Asks before a chosen file becomes a garden: what it holds, and what this catalogue does not have. */
export function GardenImportDialog({ checked: { summary, missing }, onConfirm, onCancel }: Props) {
  const { t, locale } = useI18n();
  const { name, exportedAt, drafts, records, activities, notes, photos } = summary;
  return (
    <ConfirmSheet
      title={t('gardenTransfer.confirmTitle')}
      actionLabel={t('gardenTransfer.confirm')}
      busyLabel={t('gardenTransfer.importing')}
      variant="primary"
      onConfirm={onConfirm}
      onCancel={onCancel}
    >
      <p>{t('gardenTransfer.confirmDescription')}</p>
      <ValueList
        values={[
          { label: t('gardenTransfer.fileGarden'), value: name },
          { label: t('gardenTransfer.fileExported'), value: formatInstantDay(exportedAt, locale) },
          {
            label: t('gardenTransfer.fileContents'),
            value: t('gardenTransfer.fileContentsValue', { drafts, records, activities, notes, photos }),
            wide: true,
          },
        ]}
      />
      {missing.length > 0 && <p>{t('gardenTransfer.missing', { names: formatList(missing, locale) })}</p>}
    </ConfirmSheet>
  );
}
