import { useI18n } from '../../shared/i18n/I18nProvider';
import { Button } from '../../shared/ui/Button';
import type { NoteTarget, OpenItemNotes } from './noteModel';

export function NoteItemActions({ target, onOpen, disabled }: { target: NoteTarget; onOpen: OpenItemNotes; disabled?: boolean }) {
  const { t } = useI18n();
  return <div className="grid grid-cols-2 gap-2">
    <Button type="button" variant="secondary" disabled={disabled} onClick={() => onOpen(target)}>{t('notes.title')}</Button>
    <Button type="button" disabled={disabled} onClick={() => onOpen(target, 'new')}>{t('notes.add')}</Button>
  </div>;
}
