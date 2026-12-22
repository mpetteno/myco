import type { Catalogue } from '@/domain/catalogue/catalogue';
import type { CatalogueSection, CatalogueSelection } from '@/features/catalogue/components/CatalogueEntries';

import { PlantEntryForm } from './PlantEntryForm';

type Props = {
  section: CatalogueSection;
  data: Catalogue;
  current?: CatalogueSelection;
  onCancel: () => void;
  onSaved: (entry: CatalogueSelection) => void;
};

export function PlantCatalogueEditor({ section, data, current, onCancel, onSaved }: Props) {
  return (
    <PlantEntryForm
      readOnly={!data.isAdmin}
      kind={section === 'families' ? 'family' : 'plant'}
      families={data.families}
      current={current}
      onCancel={onCancel}
      onSaved={onSaved}
    />
  );
}
