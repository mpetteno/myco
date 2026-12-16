import { AuthScreen } from '@/features/account/components/AuthScreen';
import { AuthShell } from '@/features/account/components/AuthShell';
import { PasswordChangeScreen } from '@/features/account/components/PasswordChangeScreen';
import { UserLanguageProvider } from '@/features/account/components/UserLanguageProvider';
import { CatalogueTranslationsProvider } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import { useRetrySession, useSession } from '@/shared/account/SessionProvider';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';
import { Hint } from '@/shared/ui/Hint';

import { GardensWorkspace } from './shell/GardensWorkspace';

export function App() {
  const { t } = useI18n();
  const session = useSession();
  const retry = useRetrySession();
  if (session === 'loading')
    return (
      <AuthShell title={t('auth.welcome')}>
        <Hint size="sm" role="status">
          {t('auth.checkingSession')}
        </Hint>
      </AuthShell>
    );
  if (session === 'failed')
    return (
      <AuthShell title={t('auth.sessionFailed')}>
        <ErrorText role="alert">{t('auth.sessionUnavailable')}</ErrorText>
        <Button type="button" onClick={retry}>
          {t('translation.retry')}
        </Button>
      </AuthShell>
    );
  if (session === 'signed-out') return <AuthScreen />;
  const { user } = session;
  if (user.mustChangePassword) return <PasswordChangeScreen email={user.email} />;
  return (
    <UserLanguageProvider key={user.id}>
      <CatalogueTranslationsProvider userId={user.id}>
        <GardensWorkspace />
      </CatalogueTranslationsProvider>
    </UserLanguageProvider>
  );
}
