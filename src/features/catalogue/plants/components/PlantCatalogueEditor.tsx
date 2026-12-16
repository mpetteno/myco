import type { Catalogue, PlantDetails, PlantType } from '@/domain/catalogue/catalogue';
import { saveFamily, savePlant } from '@/features/catalogue/api/catalogueRepository';
import type { CatalogueSection, CatalogueSelection } from '@/features/catalogue/components/CatalogueEntries';
import { useCatalogueSaved } from '@/features/catalogue/hooks/useCatalogueSaved';

import { PlantEntryForm } from './PlantEntryForm';

type Props = {
  section: CatalogueSection;
  data: Catalogue;
  current?: CatalogueSelection;
  onCancel: () => void;
  onSaved: (entry: CatalogueSelection) => void;
};

export function PlantCatalogueEditor({ section, data, current, onCancel, onSaved }: Props) {
  const catalogueSaved = useCatalogueSaved();
  return (
    <PlantEntryForm
      readOnly={!data.isAdmin}
      kind={section === 'families' ? 'family' : 'plant'}
      families={data.families}
      current={current}
      onCancel={onCancel}
      onSave={async (details) => {
        const entry =
          section === 'families'
            ? await saveFamily(details, current)
            : await savePlant(details as PlantDetails, current as PlantType | undefined);
        // The form takes the saved version first: it holds even when the lists cannot be read again.
        onSaved(entry);
        await catalogueSaved();
      }}
    />
  );
}
