import { useI18n } from '@/shared/i18n/I18nProvider';
import { ConfirmSheet } from '@/shared/ui/ConfirmSheet';

type Props = {
  /** Deletes the note; rejects when the delete failed. */
  onDelete: () => Promise<void>;
  onCancel: () => void;
};

/** Asks before a note is deleted, and shows why a delete failed. */
export function NoteDeleteConfirm({ onDelete, onCancel }: Props) {
  const { t } = useI18n();
  return (
    <ConfirmSheet
      title={t('notes.delete')}
      actionLabel={t('notes.delete')}
      busyLabel={t('editor.deleting')}
      onConfirm={onDelete}
      onCancel={onCancel}
    >
      <p>{t('notes.confirmDelete')}</p>
    </ConfirmSheet>
  );
}
