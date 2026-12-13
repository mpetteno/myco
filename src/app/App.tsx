import { AuthScreen } from '@/features/account/AuthScreen';
import { AuthShell } from '@/features/account/AuthShell';
import { PasswordChangeScreen } from '@/features/account/PasswordChangeScreen';
import { useAuthSession } from '@/features/account/useAuthSession';
import { UserLanguageProvider } from '@/features/account/UserLanguageProvider';
import { CatalogueTranslationsProvider } from '@/features/catalogue/localization/CatalogueTranslationsProvider';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

import { GardensWorkspace } from './shell/GardensWorkspace';

export function App() {
  const { t } = useI18n();
  const auth = useAuthSession();
  if (auth.loading)
    return (
      <AuthShell title={t('auth.welcome')}>
        <p role="status" className="text-sm text-stone-600 dark:text-stone-400">
          {t('auth.checkingSession')}
        </p>
      </AuthShell>
    );
  if (auth.error)
    return (
      <AuthShell title={t('auth.sessionFailed')}>
        <p role="alert" className="text-sm text-red-700 dark:text-red-400">
          {t('auth.sessionUnavailable')}
        </p>
        <Button type="button" onClick={auth.retry}>
          {t('translation.retry')}
        </Button>
      </AuthShell>
    );
  if (!auth.session) return <AuthScreen />;
  if (auth.session.user.mustChangePassword) return <PasswordChangeScreen email={auth.session.user.email} />;
  return (
    <UserLanguageProvider key={auth.session.user.id} user={auth.session.user}>
      <CatalogueTranslationsProvider userId={auth.session.user.id}>
        <GardensWorkspace user={auth.session.user} />
      </CatalogueTranslationsProvider>
    </UserLanguageProvider>
  );
}
