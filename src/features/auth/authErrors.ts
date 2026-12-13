import { english } from '../../shared/i18n/i18n';
import type { Translator } from '../../shared/i18n/i18n';

export function authErrorMessage(error: unknown, t: Translator = english): string {
  const code = error && typeof error === 'object' && 'code' in error ? error.code : null;
  switch (code) {
    case 'invalid_credentials':
      return t('auth.credentials');
    case 'email_not_confirmed':
      return t('auth.unconfirmed');
    case 'user_already_exists':
      return t('auth.existingUser');
    case 'same_password':
      return t('auth.samePassword');
    case 'weak_password':
      return t('auth.weakPassword');
    case 'over_email_send_rate_limit':
    case 'over_request_rate_limit':
      return t('auth.rateLimit');
    case 'signup_disabled':
      return t('auth.signupDisabled');
    case 'email_address_invalid':
      return t('auth.invalidEmail');
    case 'email_address_not_authorized':
      return t('auth.unauthorizedEmail');
  }
  if (error instanceof TypeError || (error instanceof Error && error.name === 'AuthRetryableFetchError')) {
    return t('auth.connection');
  }
  return t('auth.requestFailed');
}
