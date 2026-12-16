/*
 * The words for a sign-in, sign-up, password or language request the account service refused
 * or did not answer. A lost connection and a code without words each get a general message,
 * never the service's own text.
 */

import type { ErrorTexts } from '@/shared/errors/dataError';

/** The message for each code the account service refuses a request with, and for each kind of failure. */
export const authTexts: ErrorTexts = {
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
  offline: 'auth.connection',
  denied: 'auth.requestFailed',
  gone: 'auth.requestFailed',
  conflict: 'auth.requestFailed',
  invalid: 'auth.requestFailed',
  refused: 'auth.requestFailed',
  unknown: 'auth.requestFailed',
};
