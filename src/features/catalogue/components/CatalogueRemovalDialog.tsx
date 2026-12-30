import { useCatalogueRemoval } from '@/features/catalogue/hooks/useCatalogueRemoval';
import type { CatalogueRemoval } from '@/features/catalogue/hooks/useCatalogueRemoval';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { ConfirmSheet } from '@/shared/ui/ConfirmSheet';

// The entry the dialog removes is `entry`, of the kind `kind`.
type Props = CatalogueRemoval & {
  name: string;
  removesGuidance?: boolean;
  removesCropGuidance?: boolean;
  /** Called once the entry is removed, with what the screen says of it. */
  onRemoved: (said: TranslationKey) => void;
  onCancel: () => void;
};

export function CatalogueRemovalDialog(props: Props) {
  const { name, removesGuidance = false, removesCropGuidance = false, onRemoved, onCancel, ...removal } = props;
  const { t } = useI18n();
  const remove = useCatalogueRemoval();
  return (
    <ConfirmSheet
      title={t('catalogue.removeTitle', { name })}
      actionLabel={t('catalogue.confirmRemove')}
      busyLabel={t('catalogue.removing')}
      cancelLabel={t('catalogue.cancelRemoval')}
      onConfirm={async () => onRemoved(await remove(removal))}
      onCancel={onCancel}
    >
      <p>{t('catalogue.removeDescription')}</p>
      {removesGuidance && <p>{t('catalogue.removeCultivarGuidance')}</p>}
      {removesCropGuidance && <p>{t('catalogue.removeCropGuidance')}</p>}
    </ConfirmSheet>
  );
}
