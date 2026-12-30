import { useI18n } from '@/shared/i18n/I18nProvider';
import { Hint } from '@/shared/ui/Hint';
import { TextField } from '@/shared/ui/TextField';

type Props = {
  /** The id of the password field; the hint, the confirmation and the error have their own. */
  id: string;
  label: string;
  password: string;
  confirmation: string;
  disabled: boolean;
  onPassword: (value: string) => void;
  onConfirmation: (value: string) => void;
};

// The shortest password the app accepts, longer than the sign-in service's own minimum.
const MIN_PASSWORD_LENGTH = 8;

/** The new password and its confirmation, with the hint that says how long it must be. */
export function NewPasswordFields({ id, label, password, confirmation, disabled, onPassword, onConfirmation }: Props) {
  const { t } = useI18n();
  return (
    <>
      <TextField
        id={id}
        label={label}
        type="password"
        autoComplete="new-password"
        minLength={MIN_PASSWORD_LENGTH}
        required
        disabled={disabled}
        aria-describedby="password-help auth-error"
        value={password}
        onChange={(event) => onPassword(event.target.value)}
      />
      <Hint id="password-help">{t('auth.passwordHint', { minimum: MIN_PASSWORD_LENGTH })}</Hint>
      <TextField
        id="auth-confirmation"
        label={t('auth.confirmPassword')}
        type="password"
        autoComplete="new-password"
        required
        disabled={disabled}
        aria-describedby="auth-error"
        value={confirmation}
        onChange={(event) => onConfirmation(event.target.value)}
      />
    </>
  );
}
