/*
 * The message shown when the account service refuses a sign-in, sign-up or password request.
 * A lost connection and an unknown code each get a general message, never the service's own text.
 */

import { messageForCode } from '@/shared/errors/gardenErrors';
import type { CodeMessages } from '@/shared/errors/gardenErrors';
import { english } from '@/shared/i18n/i18n';
import type { Translator } from '@/shared/i18n/i18n';

// The message for each code the sign-in service refuses a request with.
const authMessages: CodeMessages = {
  invalid_credentials: 'auth.credentials',
  email_not_confirmed: 'auth.unconfirmed',
  user_already_exists: 'auth.existingUser',
  same_password: 'auth.samePassword',
  weak_password: 'auth.weakPassword',
  over_email_send_rate_limit: 'auth.rateLimit',
  over_request_rate_limit: 'auth.rateLimit',
  signup_disabled: 'auth.signupDisabled',
  email_address_invalid: 'auth.invalidEmail',
  email_address_not_authorized: 'auth.unauthorizedEmail',
};

export function authErrorMessage(error: unknown, t: Translator = english): string {
  const key = messageForCode(error, authMessages);
  if (key) return t(key);
  if (error instanceof TypeError || (error instanceof Error && error.name === 'AuthRetryableFetchError')) {
    return t('auth.connection');
  }
  return t('auth.requestFailed');
}
