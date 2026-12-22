import type { Catalogue } from '@/domain/catalogue/catalogue';
import type { CatalogueSection, CatalogueSelection } from '@/features/catalogue/components/CatalogueEntries';

import { PlantEntryForm } from './PlantEntryForm';

type Props = {
  section: CatalogueSection;
  data: Catalogue;
  current?: CatalogueSelection;
  onCancel: () => void;
  /** Called with the entry as saved, and whether the catalogue was read again after it. */
  onSaved: (entry: CatalogueSelection, readAgain: boolean) => void;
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
