import { createContext, useContext, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';

import type { AuthPort } from '@/features/account/types/authPort';
import type { AppUser } from '@/shared/account/appUser';
import { useChanged } from '@/shared/hooks/useChanged';
import { I18nProvider } from '@/shared/i18n/I18nProvider';
import type { InterfaceLanguage } from '@/shared/i18n/userLanguage';

import { useAuthService } from './AuthServiceProvider';

type LanguagePreference = {
  preference: InterfaceLanguage;
  pending: boolean;
  failed: boolean;
  change: (value: InterfaceLanguage) => Promise<void>;
};

const Context = createContext<LanguagePreference | null>(null);
export const useUserLanguage = (): LanguagePreference | null => useContext(Context);

/** Keep the authenticated workspace mounted across preference/auth metadata updates. */
export function UserLanguageProvider({
  user,
  children,
  save,
}: {
  user: AppUser;
  children: ReactNode;
  save?: AuthPort['updateLanguage'];
}) {
  const auth = useAuthService();
  const stored = user.language;
  const [preference, setPreference] = useState<InterfaceLanguage>(stored);
  const [pending, setPending] = useState(false),
    [failed, setFailed] = useState(false);
  const [browserLanguage, setBrowserLanguage] = useState(() =>
    typeof navigator === 'undefined' ? 'en' : navigator.language,
  );
  const alive = useRef(true),
    busy = useRef(false);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  if (useChanged([user.id, stored])) {
    setPreference(stored);
    setFailed(false);
  }
  useEffect(() => {
    const update = () => setBrowserLanguage(navigator.language);
    window.addEventListener('languagechange', update);
    return () => window.removeEventListener('languagechange', update);
  }, []);
  async function change(value: InterfaceLanguage) {
    if (busy.current || value === preference) return;
    busy.current = true;
    setPending(true);
    setFailed(false);
    try {
      await (save ?? auth.updateLanguage)(user.id, value);
      if (alive.current) setPreference(value);
    } catch {
      if (alive.current) setFailed(true);
    } finally {
      busy.current = false;
      if (alive.current) setPending(false);
    }
  }
  return (
    <Context value={{ preference, pending, failed, change }}>
      <I18nProvider locale={preference === 'system' ? browserLanguage : preference}>{children}</I18nProvider>
    </Context>
  );
}
