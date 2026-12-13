import { useRef, useState } from 'react';

import { useI18n } from '../../shared/i18n/I18nProvider';
import type { InterfaceLanguage } from '../../shared/i18n/userLanguage';
import { useUserLanguage } from '../../shared/i18n/UserLanguageProvider';
import { Button } from '../../shared/ui/Button';
import { SelectField } from '../../shared/ui/SelectField';
import { authErrorMessage } from './authErrors';
import type { AppUser } from './authPort';
import { useAuthService } from './AuthServiceContext';

type AccountPanelProps = { user: AppUser; beforeSignOut?: () => Promise<string | null> };

export function AccountPanel({ user, beforeSignOut }: AccountPanelProps) {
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
      <p className="text-sm text-stone-600 dark:text-stone-400">
        {t('language.signedIn')}{' '}
        <span className="block font-medium break-all text-stone-900 dark:text-stone-100">{user.email}</span>
      </p>
      <p className="text-sm leading-relaxed text-stone-600 dark:text-stone-400">{t('language.signOutHelp')}</p>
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
          <p className="text-sm text-stone-600 dark:text-stone-400">{t('language.help')}</p>
          {language.failed && (
            <p role="alert" className="text-sm text-red-700 dark:text-red-400">
              {t('language.failed')}
            </p>
          )}
        </section>
      )}
      <p role="alert" className="text-sm text-red-700 empty:hidden dark:text-red-400">
        {error}
      </p>
      <Button type="button" variant="secondary" disabled={pending || language?.pending} onClick={handleSignOut}>
        {t('language.signOut')}
      </Button>
    </div>
  );
}
