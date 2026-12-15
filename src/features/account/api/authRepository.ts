/*
 * Supabase Auth behind AuthPort, and the only place that turns a Supabase account into an
 * AppUser: the interface language and the must-change-password flag are read from the account's
 * metadata. A refusal is thrown as Supabase gives it; authErrors.ts chooses its message.
 * See docs/authentication.md, "Code".
 */

import type { Session, User } from '@supabase/supabase-js';

import type { AppSession, AuthPort } from '@/features/account/types/authPort';
import type { AppUser } from '@/shared/account/appUser';
import { interfaceLanguages, parseInterfaceLanguage } from '@/shared/i18n/userLanguage';
import { getSupabaseClient } from '@/shared/supabase/client';

export const supabaseAuth: AuthPort = {
  async signIn(email, password) {
    const { error } = await getSupabaseClient().auth.signInWithPassword({ email, password });
    if (error) throw error;
  },

  async signUp(email, password, redirectTo) {
    const { data, error } = await getSupabaseClient().auth.signUp({
      email,
      password,
      options: { emailRedirectTo: redirectTo },
    });
    if (error) throw error;
    return { needsConfirmation: !data.session };
  },

  async signOut() {
    const { error } = await getSupabaseClient().auth.signOut({ scope: 'local' });
    if (error) throw error;
  },

  observeSession(onSession, onError) {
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
    void auth
      .getSession()
      .then(({ data, error }) => {
        if (!active || receivedEvent) return;
        if (error) onError();
        else onSession(toAppSession(data.session));
      })
      .catch(() => {
        if (active && !receivedEvent) onError();
      });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  },

  async updateLanguage(userId, language) {
    if (!interfaceLanguages.includes(language)) throw new Error('Unsupported interface language.');
    const client = getSupabaseClient();
    const { data: current, error: sessionError } = await client.auth.getSession();
    if (sessionError) throw sessionError;
    if (current.session?.user.id !== userId) throw new Error('Your account changed. Open Account again.');
    // Auth merges this key into the user's metadata; unrelated profile data stays intact.
    const { data, error } = await client.auth.updateUser({ data: { ui_language: language } });
    if (error) throw error;
    if (data.user?.id !== userId) throw new Error('Your account changed. Open Account again.');
    return toAppUser(data.user);
  },

  async changePassword(password) {
    const { data, error } = await getSupabaseClient().auth.updateUser({
      password,
      data: { must_change_password: false },
    });
    if (error) throw error;
    return toAppUser(data.user);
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
