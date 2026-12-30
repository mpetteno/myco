import type { ReferenceRow, ReferenceTable } from '@/domain/catalogue/referenceTables';
import { CatalogueRemovalDialog } from '@/features/catalogue/components/CatalogueRemovalDialog';
import type { TranslationKey } from '@/shared/i18n/i18n';

type Props = {
  row: ReferenceRow;
  section: ReferenceTable;
  /** The row's title in the reader's language. */
  name: string;
  onCancel: () => void;
  onRemoved: (said: TranslationKey) => void;
};

export function ReferenceRemovalDialog({ row, section, name, onCancel, onRemoved }: Props) {
  return (
    <CatalogueRemovalDialog
      name={name}
      kind={section === 'mulch_categories' ? 'mulch_category' : 'cultivar'}
      entry={row}
      removesGuidance={section === 'plant_cultivars'}
      onCancel={onCancel}
      onRemoved={onRemoved}
    />
  );
}
