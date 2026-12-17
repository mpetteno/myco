import { useCatalogueSaved } from '@/features/catalogue/hooks/useCatalogueSaved';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { ConfirmSheet } from '@/shared/ui/ConfirmSheet';

export function CatalogueRemovalDialog({
  name,
  removesGuidance = false,
  removesCropGuidance = false,
  onRemove,
  onRemoved,
  onCancel,
}: {
  name: string;
  removesGuidance?: boolean;
  removesCropGuidance?: boolean;
  onRemove: () => Promise<void>;
  onRemoved: () => void;
  onCancel: () => void;
}) {
  const { t } = useI18n();
  const catalogueSaved = useCatalogueSaved();
  return (
    <ConfirmSheet
      title={t('catalogue.removeTitle', { name })}
      actionLabel={t('catalogue.confirmRemove')}
      busyLabel={t('catalogue.removing')}
      cancelLabel={t('catalogue.cancelRemoval')}
      onConfirm={async () => {
        await onRemove();
        await catalogueSaved();
        onRemoved();
      }}
      onCancel={onCancel}
    >
      <p>{t('catalogue.removeDescription')}</p>
      {removesGuidance && <p>{t('catalogue.removeCultivarGuidance')}</p>}
      {removesCropGuidance && <p>{t('catalogue.removeCropGuidance')}</p>}
    </ConfirmSheet>
  );
}
