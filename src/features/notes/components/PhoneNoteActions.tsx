import type { NoteTarget } from '@/domain/notes/notes';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

const phoneNoteModes = ['create', 'view'] as const;
export type PhoneNoteMode = (typeof phoneNoteModes)[number];

export function PhoneNoteActions({
  target,
  context,
  secondaryAdd,
  onOpen,
}: {
  target: NoteTarget;
  context?: string;
  secondaryAdd?: boolean;
  onOpen: (target: NoteTarget, mode: PhoneNoteMode, origin: HTMLButtonElement) => void;
}) {
  const { t } = useI18n();
  const add = t('notes.add');
  const view = t('phone.viewNotes');
  return (
    <div className="grid grid-cols-2 gap-2">
      <Button
        type="button"
        variant={secondaryAdd ? 'secondary' : 'primary'}
        className="wrap-anywhere"
        aria-label={context ? `${add} · ${context}` : undefined}
        onClick={(event) => onOpen(target, 'create', event.currentTarget)}
      >
        {add}
      </Button>
      <Button
        type="button"
        variant="secondary"
        className="wrap-anywhere"
        aria-label={context ? `${view} · ${context}` : undefined}
        onClick={(event) => onOpen(target, 'view', event.currentTarget)}
      >
        {view}
      </Button>
    </div>
  );
}
