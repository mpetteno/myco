/*
 * The words for a sign-in, sign-up, password or language request the account service refused.
 * A lost connection and a code without words each read as everywhere, never as the service's
 * own text.
 */

import type { ErrorTexts } from '@/shared/errors/dataError';

/** The message for each code the account service refuses a request with. */
export const authTexts: ErrorTexts = {
  invalid_credentials: 'auth.credentials',
  email_not_confirmed: 'auth.unconfirmed',
  user_already_exists: 'auth.existingUser',
  same_password: 'auth.samePassword',
  weak_password: 'auth.weakPassword',
  // Only the choice in place of a temporary password can be this late: a change from Account signs in first.
  reauthentication_needed: 'auth.signInTooOld',
  over_email_send_rate_limit: 'auth.rateLimit',
  over_request_rate_limit: 'auth.rateLimit',
  signup_disabled: 'auth.signupDisabled',
  email_address_invalid: 'auth.invalidEmail',
  email_address_not_authorized: 'auth.unauthorizedEmail',
  // The account has no "someone changed this": a conflict without a code reads as unknown.
  conflict: 'error.unknown',
};

/** The same, where only the current password is asked for: a wrong one says so, not the email. */
export const currentPasswordTexts: ErrorTexts = { ...authTexts, invalid_credentials: 'account.currentPasswordWrong' };
