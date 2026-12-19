import { useSignedInUser } from '@/shared/account/SessionProvider';
import { DataError, errorText } from '@/shared/errors/dataError';
import { useSave } from '@/shared/hooks/useSave';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { interfaceLanguages } from '@/shared/i18n/userLanguage';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';
import { Hint } from '@/shared/ui/Hint';
import { SelectField } from '@/shared/ui/SelectField';

import { useAuthService } from './AuthServiceProvider';
import { useUserLanguage } from './UserLanguageProvider';

export function AccountPanel({ beforeSignOut }: { beforeSignOut?: () => Promise<string | null> }) {
  const { t } = useI18n();
  const auth = useAuthService();
  const user = useSignedInUser();
  const language = useUserLanguage();
  const signOut = useSave<void, void>({
    name: 'sign out',
    save: async () => {
      // What still has to be saved or finished first, in the reader's language.
      const problem = await beforeSignOut?.();
      if (problem) throw new DataError('refused', { text: problem });
      await auth.signOut();
    },
  });
  const { pending } = signOut;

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
            values={interfaceLanguages}
            onChoose={(value) => void language.change(value)}
          >
            <option value="system">{t('language.system')}</option>
            <option value="en">English</option>
            <option value="it">Italiano</option>
          </SelectField>
          <Hint size="sm">{t('language.help')}</Hint>
          {language.failure && <ErrorText role="alert">{t(language.failure)}</ErrorText>}
        </section>
      )}
      <ErrorText role="alert">{signOut.failure ? errorText(signOut.failure, t) : ''}</ErrorText>
      <Button
        type="button"
        variant="secondary"
        busy={pending}
        disabled={language?.pending}
        onClick={() => void signOut.run()}
      >
        {t('language.signOut')}
      </Button>
    </div>
  );
}
