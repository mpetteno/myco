import { useLayoutEffect, useRef, useState } from 'react';

import type { NewPassword } from '@/features/account/types/newPassword';
import { useSave } from '@/shared/hooks/useSave';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { SuccessText } from '@/shared/ui/SuccessText';

import { useAuthService } from './AuthServiceProvider';
import { PasswordForm } from './PasswordForm';

type Props = {
  disabled: boolean;
  /** Told when the change starts and when it was answered. */
  onBusy?: (busy: boolean) => void;
};

/** The button that opens the form for a new password, which asks for the current one too. */
export function ChangePassword({ disabled, onBusy }: Props) {
  const { t } = useI18n();
  const auth = useAuthService();
  const [open, setOpen] = useState(false);
  const [changed, setChanged] = useState(false);
  const section = useRef<HTMLElement>(null);
  const change = useSave<NewPassword, void>({
    name: 'password replacement',
    save: ({ current, next }) => auth.replacePassword(current, next),
  });
  const swapped = useRef(false);

  // The form takes the place of its button, and the button the form's: each gets the focus.
  useLayoutEffect(() => {
    if (swapped.current) section.current?.querySelector<HTMLElement>(open ? 'input' : 'button')?.focus();
    swapped.current = false;
  }, [open]);

  function show(form: boolean) {
    swapped.current = true;
    change.clear();
    setOpen(form);
  }

  async function save(password: NewPassword) {
    onBusy?.(true);
    const outcome = await change.run(password);
    onBusy?.(false);
    if (outcome.status !== 'saved') return;
    setChanged(true);
    show(false);
  }

  return (
    <section ref={section} className="space-y-4">
      <SuccessText role="status">{changed && t('account.passwordChanged')}</SuccessText>
      {open ? (
        <>
          <h3 className="font-medium">{t('account.changePassword')}</h3>
          <PasswordForm
            asksCurrent
            pending={change.pending}
            disabled={disabled}
            failure={change.failure}
            onStart={change.clear}
            onSave={(password) => void save(password)}
          />
          <Button type="button" variant="secondary" disabled={change.pending} onClick={() => show(false)}>
            {t('editor.cancel')}
          </Button>
        </>
      ) : (
        <Button
          type="button"
          variant="secondary"
          disabled={disabled}
          onClick={() => {
            setChanged(false);
            show(true);
          }}
        >
          {t('account.changePassword')}
        </Button>
      )}
    </section>
  );
}
