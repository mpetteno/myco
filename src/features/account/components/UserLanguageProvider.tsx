import { createContext, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';

import { useSignedInUser } from '@/shared/account/SessionProvider';
import { useChanged } from '@/shared/hooks/useChanged';
import { useSave } from '@/shared/hooks/useSave';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { I18nProvider } from '@/shared/i18n/I18nProvider';
import type { InterfaceLanguage } from '@/shared/i18n/userLanguage';

import { useAuthService } from './AuthServiceProvider';

type LanguagePreference = {
  preference: InterfaceLanguage;
  pending: boolean;
  /** Why the last change was not saved, as a message: the general one, or that the account changed. */
  failure: TranslationKey | null;
  change: (value: InterfaceLanguage) => Promise<void>;
};

const UserLanguageContext = createContext<LanguagePreference | null>(null);
export const useUserLanguage = (): LanguagePreference | null => useContext(UserLanguageContext);

/** Keep the authenticated workspace mounted across preference/auth metadata updates. */
export function UserLanguageProvider({ children }: { children: ReactNode }) {
  const auth = useAuthService();
  const user = useSignedInUser();
  const stored = user.language;
  const [preference, setPreference] = useState<InterfaceLanguage>(stored);
  const [failure, setFailure] = useState<TranslationKey | null>(null);
  const [browserLanguage, setBrowserLanguage] = useState(() =>
    typeof navigator === 'undefined' ? 'en' : navigator.language,
  );
  const save = useSave<InterfaceLanguage, unknown>({
    name: 'interface language',
    save: (value) => auth.updateLanguage(user.id, value),
  });
  const { pending } = save;
  // The provider is keyed by the account, so only the stored language changes under it.
  if (useChanged([stored])) {
    setPreference(stored);
    setFailure(null);
  }
  useEffect(() => {
    const update = () => setBrowserLanguage(navigator.language);
    window.addEventListener('languagechange', update);
    return () => window.removeEventListener('languagechange', update);
  }, []);
  async function change(value: InterfaceLanguage) {
    if (value === preference) return;
    setFailure(null);
    const outcome = await save.run(value);
    if (outcome.status === 'saved') setPreference(value);
    // Another account signed in in another tab: saving again cannot help.
    if (outcome.status === 'failed')
      setFailure(outcome.failure.kind === 'conflict' ? 'auth.accountChanged' : 'account.languageFailed');
  }
  const language: LanguagePreference = { preference, pending, failure, change };
  return (
    <UserLanguageContext value={language}>
      <I18nProvider locale={preference === 'system' ? browserLanguage : preference}>{children}</I18nProvider>
    </UserLanguageContext>
  );
}
