import type { ReferenceRow, ReferenceTable } from '@/domain/catalogue/referenceModel';
import { removeCatalogueEntry } from '@/features/catalogue/api/catalogueRemovalRepository';
import { CatalogueRemovalDialog } from '@/features/catalogue/components/CatalogueRemovalDialog';
import { removeCultivar } from '@/features/catalogue/reference/api/referenceRepository';

type Props = {
  row: ReferenceRow;
  section: ReferenceTable;
  /** The row's title in the reader's language. */
  name: string;
  onCancel: () => void;
  onRemoved: () => void;
};

export function ReferenceRemovalDialog({ row, section, name, onCancel, onRemoved }: Props) {
  return (
    <CatalogueRemovalDialog
      name={name}
      removesGuidance={section === 'plant_cultivars'}
      onCancel={onCancel}
      onRemove={() =>
        section === 'mulch_categories' ? removeCatalogueEntry('mulch_category', row) : removeCultivar(row)
      }
      onRemoved={onRemoved}
    />
  );
}
