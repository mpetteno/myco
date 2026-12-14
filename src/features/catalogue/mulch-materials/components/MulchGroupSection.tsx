import { isLivingMulch } from '@/domain/catalogue/mulchCatalogue';
import type { MulchCategory, MulchType } from '@/domain/catalogue/mulchCatalogue';
import { CatalogueEntryRow } from '@/features/catalogue/components/CatalogueEntryRow';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import type { MulchGroup } from '@/features/catalogue/mulch-materials/types/mulchEditing';
import { plantTarget } from '@/features/catalogue/mulch-materials/utils/mulchList';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Hint } from '@/shared/ui/Hint';

import { MulchEntryActions } from './MulchEntryActions';

type Props = {
  group: MulchGroup;
  categories: readonly MulchCategory[];
  isAdmin: boolean;
  /** A search is entered, so an empty living group says nothing matched. */
  searching: boolean;
  onEdit: (item: MulchType, group: MulchGroup) => void;
  onRemove: (item: MulchType) => void;
  onOpenPlant: (item: MulchType, group: MulchGroup) => void;
};

/** One category of the material list with its materials. */
export function MulchGroupSection({ group, categories, isAdmin, searching, onEdit, onRemove, onOpenPlant }: Props) {
  const { t } = useI18n();
  const display = useCatalogueText();
  return (
    <section aria-label={group.name} className="space-y-3">
      <h3 className="font-semibold">{group.name}</h3>
      {group.living && <Hint size="sm">{t('catalogue.livingManaged')}</Hint>}
      <ul className="space-y-3">
        {group.items.map((item) => {
          const living = isLivingMulch(item, categories);
          return (
            <CatalogueEntryRow
              key={item.id}
              title={display.material(item, { captured: false })}
              titleLevel={4}
              actions={
                !living || plantTarget(item) ? (
                  <MulchEntryActions
                    item={item}
                    living={living}
                    isAdmin={isAdmin}
                    onEdit={() => onEdit(item, group)}
                    onRemove={() => onRemove(item)}
                    onOpenPlant={() => onOpenPlant(item, group)}
                  />
                ) : undefined
              }
            />
          );
        })}
      </ul>
      {group.living && !group.items.length && (
        <p className="text-sm">{t(searching ? 'catalogue.noMatchingLiving' : 'catalogue.noLivingPlants')}</p>
      )}
    </section>
  );
}
