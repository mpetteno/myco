import type { NotesScreenState } from '@/features/notes/hooks/useGardenNotes';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { ConfirmSheet } from '@/shared/ui/ConfirmSheet';

type Props = { notes: NotesScreenState };

/** Asks before a note is deleted, and shows why a delete failed. */
export function NoteDeleteConfirm({ notes }: Props) {
  const { t } = useI18n();
  return (
    <ConfirmSheet
      title={t('notes.delete')}
      actionLabel={t('notes.delete')}
      busyLabel={t('editor.deleting')}
      onConfirm={notes.remove}
      onCancel={notes.goBack}
    >
      <p>{t('notes.confirmDelete')}</p>
    </ConfirmSheet>
  );
}
