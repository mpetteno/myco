import type { MulchType } from '@/domain/catalogue/mulchCatalogue';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

type Props = {
  item: MulchType;
  /** A living material is a crop: it opens the plant page instead of a form. */
  living: boolean;
  isAdmin: boolean;
  onEdit: () => void;
  onRemove: () => void;
  onOpenPlant: () => void;
};

/** The buttons of a material in the list: view or edit and remove, or the plant page of a living one. */
export function MulchEntryActions({ item, living, isAdmin, onEdit, onRemove, onOpenPlant }: Props) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const name = display.material(item, { captured: false });
  if (living)
    return (
      <Button
        variant="secondary"
        data-detail-entry={item.id}
        aria-label={t(item.cultivarId ? 'catalogue.openCultivar' : 'catalogue.openCrop', { name })}
        onClick={onOpenPlant}
      >
        {t('catalogue.viewPlant')}
      </Button>
    );
  return (
    <>
      <Button
        variant="secondary"
        data-detail-entry={item.id}
        aria-label={t(isAdmin ? 'translation.editNamed' : 'translation.viewNamed', { name })}
        onClick={onEdit}
      >
        {t(isAdmin ? 'catalogue.edit' : 'translation.view')}
      </Button>
      {isAdmin && (
        <Button type="button" variant="danger" aria-label={t('catalogue.removeNamed', { name })} onClick={onRemove}>
          {t('catalogue.remove')}
        </Button>
      )}
    </>
  );
}
