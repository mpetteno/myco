import type { NotesScreenState } from '@/features/notes/hooks/useGardenNotes';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { paleErrorText } from '@/shared/ui/classNames';

type Props = { notes: NotesScreenState };

/** Asks before a note is deleted, and shows why a delete failed. */
export function NoteDeleteConfirm({ notes }: Props) {
  const { t } = useI18n();
  const { error, pending, goBack } = notes;

  return (
    <div className="max-w-md space-y-4">
      <p>{t('notes.confirmDelete')}</p>
      {error && (
        <p role="alert" className={paleErrorText}>
          {t(error)}
        </p>
      )}
      <div className="grid grid-cols-2 gap-2">
        <Button type="button" variant="secondary" disabled={pending} onClick={goBack}>
          {t('timeline.cancel')}
        </Button>
        <Button type="button" variant="danger" disabled={pending} onClick={() => void notes.remove()}>
          {t('notes.delete')}
        </Button>
      </div>
    </div>
  );
}
