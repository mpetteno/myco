import type { PlantFamily, Crop } from '@/domain/catalogue/catalogue';
import type { PlantListKind } from '@/features/catalogue/components/CatalogueEntries';
import { CatalogueRemovalDialog } from '@/features/catalogue/components/CatalogueRemovalDialog';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import type { TranslationKey } from '@/shared/i18n/i18n';

type Props = {
  section: PlantListKind;
  entry: PlantFamily | Crop;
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
