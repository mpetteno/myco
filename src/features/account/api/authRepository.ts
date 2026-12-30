/*
 * Supabase Auth behind AuthPort, and the only place that turns a Supabase account into an
 * AppUser: the interface language and the must-change-password flag are read from the account's
 * metadata. A refusal, or no answer, is the app's error in the words of authTexts (authErrors.ts).
 * See docs/authentication.md, "Code".
 */

import type { Session, User } from '@supabase/supabase-js';

import type { AppSession, AuthPort } from '@/features/account/types/authPort';
import type { AppUser } from '@/shared/account/appUser';
import { dataError, dataErrorOfKind } from '@/shared/errors/dataError';
import type { DataError } from '@/shared/errors/dataError';
import { interfaceLanguages, parseInterfaceLanguage } from '@/shared/i18n/userLanguage';
import { getSupabaseClient } from '@/shared/supabase/client';
import { resultOf } from '@/shared/supabase/database';

import { authTexts, currentPasswordTexts } from './authErrors';

// The last sign-out or change of password sent. Each waits for the one before: a change answered
// after a sign-out would store a session again, and the person who left would be signed in.
let lastTurn: Promise<unknown> = Promise.resolve();

export const supabaseAuth: AuthPort = {
  async signIn(email, password) {
    await resultOf(getSupabaseClient().auth.signInWithPassword({ email, password }), authTexts);
  },

  async signUp(email, password, redirectTo) {
    const created = await resultOf(
      getSupabaseClient().auth.signUp({ email, password, options: { emailRedirectTo: redirectTo } }),
      authTexts,
    );
    return { needsConfirmation: !created.session };
  },

  signOut() {
    return inTurn(async () => {
      // Signing out answers no data.
      const answer = getSupabaseClient().auth.signOut({ scope: 'local' });
      await resultOf(
        answer.then((result) => ({ ...result, data: null })),
        authTexts,
      );
    });
  },

  observeSession(onSession, onFailed) {
    const { auth } = getSupabaseClient();
    let active = true;
    let receivedEvent = false;
    const {
      data: { subscription },
    } = auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      receivedEvent = true;
      onSession(toAppSession(session));
    });

    // A newer auth event must win over an older session-restore response.
    void resultOf(auth.getSession())
      .then((restored) => {
        if (active && !receivedEvent) onSession(toAppSession(restored.session));
      })
      .catch(() => {
        if (active && !receivedEvent) onFailed();
      });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  },

  async updateLanguage(userId, language) {
    if (!interfaceLanguages.includes(language)) throw dataErrorOfKind('invalid', authTexts);
    const client = getSupabaseClient();
    const current = await resultOf(client.auth.getSession(), authTexts);
    if (current.session?.user.id !== userId) throw accountChanged();
    // Auth merges this key into the user's metadata; unrelated profile data stays intact.
    const updated = await resultOf(client.auth.updateUser({ data: { ui_language: language } }), authTexts);
    if (updated.user?.id !== userId) throw accountChanged();
    return toAppUser(updated.user);
  },

  async changePassword(password) {
    const updated = await resultOf(
      getSupabaseClient().auth.updateUser({ password, data: { must_change_password: false } }),
      authTexts,
    );
    if (!updated.user) throw dataErrorOfKind('unknown', authTexts);
    return toAppUser(updated.user);
  },

  replacePassword(current, next) {
    return inTurn(async () => {
      const { auth } = getSupabaseClient();
      const held = await resultOf(auth.getSession(), authTexts);
      const email = held.session?.user.email;
      if (!email) throw accountChanged();
      // Auth sets a new password without checking the current one: signing in with it is the check.
      await resultOf(auth.signInWithPassword({ email, password: current }), currentPasswordTexts);
      // With a new password, Auth ends every session of the account but this one.
      await supabaseAuth.changePassword(next);
    });
  },
};

/** The only place that knows Supabase's account shape. */
export const toAppUser = (user: User): AppUser => ({
  id: user.id,
  email: user.email ?? null,
  language: parseInterfaceLanguage(user.user_metadata?.ui_language),
  mustChangePassword: user.user_metadata?.must_change_password === true,
});

const toAppSession = (session: Session | null): AppSession | null =>
  session ? { user: toAppUser(session.user) } : null;

function inTurn(send: () => Promise<void>): Promise<void> {
  const turn = lastTurn.then(send, send);
  lastTurn = turn;
  return turn;
}

// The session the browser holds is another account's: someone signed in in another tab.
function accountChanged(): DataError {
  return dataError('auth.accountChanged', { kind: 'conflict' });
}
