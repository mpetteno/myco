import { AuthScreen } from '@/features/account/components/AuthScreen';
import { AuthShell } from '@/features/account/components/AuthShell';
import { PasswordChangeScreen } from '@/features/account/components/PasswordChangeScreen';
import { UserLanguageProvider } from '@/features/account/components/UserLanguageProvider';
import { useAuthSession } from '@/features/account/hooks/useAuthSession';
import { CatalogueTranslationsProvider } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';
import { Hint } from '@/shared/ui/Hint';

import { GardensWorkspace } from './shell/GardensWorkspace';

export function App() {
  const { t } = useI18n();
  const auth = useAuthSession();
  if (auth.loading)
    return (
      <AuthShell title={t('auth.welcome')}>
        <Hint size="sm" role="status">
          {t('auth.checkingSession')}
        </Hint>
      </AuthShell>
    );
  if (auth.error)
    return (
      <AuthShell title={t('auth.sessionFailed')}>
        <ErrorText role="alert">{t('auth.sessionUnavailable')}</ErrorText>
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
