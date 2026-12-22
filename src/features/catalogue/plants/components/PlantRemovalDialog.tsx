import type { PlantFamily, PlantType } from '@/domain/catalogue/catalogue';
import { CatalogueRemovalDialog } from '@/features/catalogue/components/CatalogueRemovalDialog';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import type { TranslationKey } from '@/shared/i18n/i18n';

type Props = {
  section: 'families' | 'plants';
  entry: PlantFamily | PlantType;
  onCancel: () => void;
  onRemoved: (said: TranslationKey) => void;
};

export function PlantRemovalDialog({ section, entry, onCancel, onRemoved }: Props) {
  const display = useCatalogueText();
  return (
    <CatalogueRemovalDialog
      name={display.name(section === 'families' ? 'plant_families' : 'crops', entry)}
      kind={section === 'families' ? 'plant_family' : 'crop'}
      entry={entry}
      removesCropGuidance={section === 'plants'}
      onCancel={onCancel}
      onRemoved={onRemoved}
    />
  );
}
