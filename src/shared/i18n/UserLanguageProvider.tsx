import { createContext, useContext, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { User } from '@supabase/supabase-js';
import { I18nProvider } from './I18nProvider';
import { parseInterfaceLanguage, saveUserLanguage } from './userLanguage';
import type { InterfaceLanguage } from './userLanguage';

type LanguagePreference = { preference: InterfaceLanguage; pending: boolean; failed: boolean; change: (value: InterfaceLanguage) => Promise<void> };
const Context = createContext<LanguagePreference | null>(null);
export const useUserLanguage = () => useContext(Context);

// Keep the authenticated workspace mounted across preference/auth metadata updates.
export function UserLanguageProvider({ user, children, save = saveUserLanguage }: {
  user: User; children: ReactNode; save?: typeof saveUserLanguage;
}) {
  const stored = parseInterfaceLanguage(user.user_metadata?.ui_language);
  const [preference, setPreference] = useState<InterfaceLanguage>(stored);
  const [pending, setPending] = useState(false), [failed, setFailed] = useState(false);
  const [browserLanguage, setBrowserLanguage] = useState(() => typeof navigator === 'undefined' ? 'en' : navigator.language);
  const alive = useRef(true), busy = useRef(false);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => { setPreference(stored); setFailed(false); }, [user.id, stored]);
  useEffect(() => {
    const update = () => setBrowserLanguage(navigator.language);
    window.addEventListener('languagechange', update);
    return () => window.removeEventListener('languagechange', update);
  }, []);
  async function change(value: InterfaceLanguage) {
    if (busy.current || value === preference) return;
    busy.current = true; setPending(true); setFailed(false);
    try { await save(user.id, value); if (alive.current) setPreference(value); }
    catch { if (alive.current) setFailed(true); }
    finally { busy.current = false; if (alive.current) setPending(false); }
  }
  return <Context value={{preference,pending,failed,change}}><I18nProvider locale={preference === 'system' ? browserLanguage : preference}>{children}</I18nProvider></Context>;
}
