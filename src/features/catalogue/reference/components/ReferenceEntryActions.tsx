import type { ReferenceRow, ReferenceTable } from '@/domain/catalogue/referenceTables';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

// Sections whose entries an administrator may remove from the list.
const removableSections: readonly ReferenceTable[] = ['plant_cultivars', 'mulch_categories'];

type Props = {
  row: ReferenceRow;
  section: ReferenceTable;
  isAdmin: boolean;
  /** The row's title, for the remove button's name. */
  title: string;
  /** Opens a cultivar's detail. */
  onOpen: (row: ReferenceRow) => void;
  onEdit: (row: ReferenceRow) => void;
  onRemove: (row: ReferenceRow) => void;
};

export function ReferenceEntryActions({ row, section, isAdmin, title, onOpen, onEdit, onRemove }: Props) {
  const { t } = useI18n();
  return (
    <>
      {section === 'plant_cultivars' ? (
        <Button variant="secondary" data-detail-entry={row.id} onClick={() => onOpen(row)}>
          {t(isAdmin ? 'catalogue.edit' : 'translation.view')}
        </Button>
      ) : (
        isAdmin && (
          <Button variant="secondary" onClick={() => onEdit(row)}>
            {t('catalogue.edit')}
          </Button>
        )
      )}
      {isAdmin && removableSections.includes(section) && (
        <Button
          type="button"
          variant="danger"
          aria-label={t('catalogue.removeNamed', { name: title })}
          onClick={() => onRemove(row)}
        >
          {t('catalogue.remove')}
        </Button>
      )}
    </>
  );
}
