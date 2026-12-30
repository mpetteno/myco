import { useId } from 'react';

import { useI18n } from '@/shared/i18n/I18nProvider';
import { subduedText } from '@/shared/ui/classNames';

type Props = {
  disabled: boolean;
  /** Why the notes cannot be opened, said beside the button. */
  reason: string | undefined;
  /** The header says the reason in a line of its own on a window too narrow for it here. */
  reasonInLine: boolean;
  onNotes: () => void;
};

/** Opens the notes of what the screen shows. */
export function WorkspaceNotesButton({ disabled, reason, reasonInLine, onNotes }: Props) {
  const { t } = useI18n();
  const reasonId = useId();
  const button = (
    <button
      type="button"
      disabled={disabled}
      aria-describedby={reason && reasonId}
      onClick={onNotes}
      className="min-h-11 shrink-0 cursor-pointer rounded-lg border border-stone-200 px-2 text-sm font-medium hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-green-600 disabled:opacity-50 dark:border-stone-700 dark:hover:bg-stone-800"
    >
      {t('notes.title')}
    </button>
  );
  if (!reason) return button;
  return (
    <div className="flex min-w-0 items-center gap-2">
      {button}
      <p id={reasonId} className={`max-w-56 min-w-0 text-xs ${subduedText} ${reasonInLine ? 'hidden lg:block' : ''}`}>
        {reason}
      </p>
    </div>
  );
}
