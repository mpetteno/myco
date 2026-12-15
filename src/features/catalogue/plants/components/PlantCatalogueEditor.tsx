import type { Catalogue, PlantDetails, PlantType } from '@/domain/catalogue/catalogue';
import { saveFamily, savePlant } from '@/features/catalogue/api/catalogueRepository';
import type { CatalogueSection, CatalogueSelection } from '@/features/catalogue/components/CatalogueEntries';

import { PlantEntryForm } from './PlantEntryForm';

type Props = {
  section: CatalogueSection;
  data: Catalogue;
  current?: CatalogueSelection;
  onCancel: () => void;
  onSaved: (key: CatalogueSection, entry: CatalogueSelection) => void;
};

export function PlantCatalogueEditor({ section, data, current, onCancel, onSaved }: Props) {
  return (
    <PlantEntryForm
      readOnly={!data.isAdmin}
      kind={section === 'families' ? 'family' : 'plant'}
      families={data.families}
      current={current}
      onCancel={onCancel}
      onSave={async (details) =>
        section === 'families'
          ? onSaved('families', await saveFamily(details, current))
          : onSaved('plants', await savePlant(details as PlantDetails, current as PlantType | undefined))
      }
    />
  );
}
