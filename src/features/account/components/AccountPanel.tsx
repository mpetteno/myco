import { useRef, useState } from 'react';

import { authErrorMessage } from '@/features/account/api/authErrors';
import type { AppUser } from '@/shared/account/appUser';
import { useI18n } from '@/shared/i18n/I18nProvider';
import type { InterfaceLanguage } from '@/shared/i18n/userLanguage';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';
import { Hint } from '@/shared/ui/Hint';
import { SelectField } from '@/shared/ui/SelectField';

import { useAuthService } from './AuthServiceProvider';
import { useUserLanguage } from './UserLanguageProvider';

type AccountPanelProps = { user: AppUser; beforeSignOut?: () => Promise<string | null> };

export function AccountPanel({ user, beforeSignOut }: AccountPanelProps) {
  // The React Compiler cannot compile this: a `try` with `finally`.
  'use no memo';
  const { t } = useI18n();
  const auth = useAuthService();
  const language = useUserLanguage();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const submitting = useRef(false);

  async function handleSignOut() {
    if (submitting.current || language?.pending) return;
    submitting.current = true;
    setPending(true);
    setError('');
    try {
      const problem = await beforeSignOut?.();
      if (problem) {
        setError(problem);
        return;
      }
      await auth.signOut();
    } catch (problem) {
      setError(authErrorMessage(problem, t));
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }

  return (
    <div className="space-y-4">
      <Hint size="sm">
        {t('language.signedIn')}{' '}
        <span className="block font-medium break-all text-stone-900 dark:text-stone-100">{user.email}</span>
      </Hint>
      <Hint size="sm" className="leading-relaxed">
        {t('language.signOutHelp')}
      </Hint>
      {language && (
        <section className="space-y-2">
          <SelectField
            id="account-interface-language"
            label={t('language.setting')}
            value={language.preference}
            disabled={pending || language.pending}
            onChange={(event) => void language.change(event.target.value as InterfaceLanguage)}
          >
            <option value="system">{t('language.system')}</option>
            <option value="en">English</option>
            <option value="it">Italiano</option>
          </SelectField>
          <Hint size="sm">{t('language.help')}</Hint>
          {language.failed && <ErrorText role="alert">{t('language.failed')}</ErrorText>}
        </section>
      )}
      <ErrorText role="alert">{error}</ErrorText>
      <Button type="button" variant="secondary" disabled={pending || language?.pending} onClick={handleSignOut}>
        {t('language.signOut')}
      </Button>
    </div>
  );
}
