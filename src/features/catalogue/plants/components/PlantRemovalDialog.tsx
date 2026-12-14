import type { PlantFamily, PlantType } from '@/domain/catalogue/catalogue';
import { removeCatalogueEntry } from '@/features/catalogue/api/catalogueRemovalRepository';
import { CatalogueRemovalDialog } from '@/features/catalogue/components/CatalogueRemovalDialog';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';

type Props = {
  section: 'families' | 'plants';
  entry: PlantFamily | PlantType;
  onCancel: () => void;
  onRemoved: () => void;
};

export function PlantRemovalDialog({ section, entry, onCancel, onRemoved }: Props) {
  const display = useCatalogueText();
  return (
    <CatalogueRemovalDialog
      name={display.name(section === 'families' ? 'plant_families' : 'plant_types', entry)}
      removesCropGuidance={section === 'plants'}
      onCancel={onCancel}
      onRemove={() => removeCatalogueEntry(section === 'families' ? 'plant_family' : 'plant_type', entry)}
      onRemoved={onRemoved}
    />
  );
}
