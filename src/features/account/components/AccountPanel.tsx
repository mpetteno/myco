import { useSignedInUser } from '@/shared/account/SessionProvider';
import { errorText } from '@/shared/errors/dataError';
import type { DataError } from '@/shared/errors/dataError';
import { useSave } from '@/shared/hooks/useSave';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { interfaceLanguages } from '@/shared/i18n/userLanguage';
import type { InterfaceLanguage } from '@/shared/i18n/userLanguage';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';
import { Hint } from '@/shared/ui/Hint';
import { SelectField } from '@/shared/ui/SelectField';

import { useAuthService } from './AuthServiceProvider';
import { useUserLanguage } from './UserLanguageProvider';

// Each language in its own words, the same in every language; the browser's choice is worded by the reader's.
const languageNames = { en: 'English', it: 'Italiano' } as const satisfies Record<
  Exclude<InterfaceLanguage, 'system'>,
  string
>;

export function AccountPanel({ beforeSignOut }: { beforeSignOut?: () => Promise<DataError | null> }) {
  const { t } = useI18n();
  const auth = useAuthService();
  const user = useSignedInUser();
  const language = useUserLanguage();
  const signOut = useSave<void, void>({
    name: 'sign out',
    save: async () => {
      // What still has to be saved or finished first.
      const problem = await beforeSignOut?.();
      if (problem) throw problem;
      await auth.signOut();
    },
  });
  const { pending } = signOut;

  return (
    <div className="space-y-4">
      <Hint size="sm">
        {t('account.signedIn')}{' '}
        <span className="block font-medium break-all text-stone-900 dark:text-stone-100">{user.email}</span>
      </Hint>
      <Hint size="sm" className="leading-relaxed">
        {t('account.signOutHelp')}
      </Hint>
      {language && (
        <section className="space-y-2">
          <SelectField
            id="account-interface-language"
            label={t('account.language')}
            value={language.preference}
            disabled={pending || language.pending}
            values={interfaceLanguages}
            onChoose={(value) => void language.change(value)}
          >
            {interfaceLanguages.map((value) => (
              <option key={value} value={value}>
                {value === 'system' ? t('account.browserLanguage') : languageNames[value]}
              </option>
            ))}
          </SelectField>
          <Hint size="sm">{t('account.languageHelp')}</Hint>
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
        {t('account.signOut')}
      </Button>
    </div>
  );
}
