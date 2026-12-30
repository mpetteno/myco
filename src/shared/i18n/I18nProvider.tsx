import { createContext, useContext, useEffect, useMemo } from 'react';
import type { ReactNode } from 'react';

import { messageTables, createI18n } from './i18n';
import type { I18n } from './i18n';

const I18nContext = createContext(createI18n('en'));

export function I18nProvider({ children, locale }: { children: ReactNode; locale?: string }) {
  const language = locale ?? (typeof navigator === 'undefined' ? 'en' : navigator.language);
  // Kept by hand: the context's value: every screen that reads it draws again when it changes.
  const value = useMemo(() => createI18n(language, messageTables), [language]);
  useEffect(() => {
    const previous = document.documentElement.lang;
    document.documentElement.lang = value.locale;
    return () => {
      document.documentElement.lang = previous;
    };
  }, [value.locale]);
  return <I18nContext value={value}>{children}</I18nContext>;
}

export const useI18n = (): I18n => useContext(I18nContext);
