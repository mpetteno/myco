import { createContext, useContext, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';

import { useSignedInUser } from '@/shared/account/SessionProvider';
import { toDataError } from '@/shared/errors/dataError';
import { useChanged } from '@/shared/hooks/useChanged';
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

const Context = createContext<LanguagePreference | null>(null);
export const useUserLanguage = (): LanguagePreference | null => useContext(Context);

/** Keep the authenticated workspace mounted across preference/auth metadata updates. */
export function UserLanguageProvider({ children }: { children: ReactNode }) {
  // The React Compiler cannot compile this: a `try` with `finally`.
  'use no memo';
  const auth = useAuthService();
  const user = useSignedInUser();
  const stored = user.language;
  const [preference, setPreference] = useState<InterfaceLanguage>(stored);
  const [pending, setPending] = useState(false),
    [failure, setFailure] = useState<TranslationKey | null>(null);
  const [browserLanguage, setBrowserLanguage] = useState(() =>
    typeof navigator === 'undefined' ? 'en' : navigator.language,
  );
  const alive = useRef(true),
    busy = useRef(false);
  if (useChanged([user.id, stored])) {
    setPreference(stored);
    setFailure(null);
  }
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  useEffect(() => {
    const update = () => setBrowserLanguage(navigator.language);
    window.addEventListener('languagechange', update);
    return () => window.removeEventListener('languagechange', update);
  }, []);
  async function change(value: InterfaceLanguage) {
    if (busy.current || value === preference) return;
    busy.current = true;
    setPending(true);
    setFailure(null);
    try {
      await auth.updateLanguage(user.id, value);
      if (alive.current) setPreference(value);
    } catch (problem) {
      // Another account signed in in another tab: saving again cannot help.
      const changed = toDataError(problem).kind === 'conflict';
      if (alive.current) setFailure(changed ? 'auth.accountChanged' : 'language.failed');
    } finally {
      busy.current = false;
      if (alive.current) setPending(false);
    }
  }
  return (
    <Context value={{ preference, pending, failure, change }}>
      <I18nProvider locale={preference === 'system' ? browserLanguage : preference}>{children}</I18nProvider>
    </Context>
  );
}
