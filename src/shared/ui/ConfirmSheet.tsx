import { useId } from 'react';
import type { ReactNode } from 'react';

import { errorText } from '@/shared/errors/dataError';
import { useSave } from '@/shared/hooks/useSave';
import { useI18n } from '@/shared/i18n/I18nProvider';

import { Button } from './Button';
import type { ButtonVariant } from './Button';
import { Sheet } from './Sheet';
import { StatusText } from './StatusText';

type Props = {
  /** The question, as the title of the dialog. */
  title: string;
  /** What the action does. The dialog is described by it. */
  children: ReactNode;
  /** The words of the button that acts. */
  actionLabel: string;
  /** Its words while it works, such as "Deleting…". */
  busyLabel?: string;
  /** Its look: `danger` unless given. */
  variant?: Extract<ButtonVariant, 'danger' | 'primary' | 'secondary'>;
  /** The words of the way back, which say what is kept where there are such words. Cancel unless given. */
  cancelLabel?: string;
  /**
   * Does what was asked. The dialog stays open and busy until this answers: the caller closes
   * it on success, and a rejection is shown in the dialog, which can then be tried again.
   */
  onConfirm: () => Promise<unknown>;
  onCancel: () => void;
};

/**
 * Asks before something that cannot be taken back: an alert dialog with the action first and
 * the way back last. It runs the action once at a time and shows why it failed.
 */
export function ConfirmSheet({
  title,
  children,
  actionLabel,
  busyLabel,
  variant = 'danger',
  cancelLabel,
  onConfirm,
  onCancel,
}: Props) {
  const { t } = useI18n();
  const question = useId();
  const { run, pending, failure } = useSave<void, unknown>({ name: 'confirmation', save: () => onConfirm() });
  return (
    <Sheet title={title} role="alertdialog" aria-describedby={question} dismissible={!pending} onClose={onCancel}>
      <div className="space-y-4">
        <div id={question} className="space-y-4">
          {children}
        </div>
        <StatusText alert>{failure ? errorText(failure, t) : ''}</StatusText>
        <Button type="button" variant={variant} busy={pending} busyLabel={busyLabel} onClick={() => void run()}>
          {actionLabel}
        </Button>
        <Button type="button" variant="secondary" disabled={pending} onClick={onCancel}>
          {cancelLabel ?? t('editor.cancel')}
        </Button>
      </div>
    </Sheet>
  );
}
