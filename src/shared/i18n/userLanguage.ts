import { getSupabaseClient } from '../supabase/client';

export const interfaceLanguages = ['system', 'en', 'it'] as const;
export type InterfaceLanguage = typeof interfaceLanguages[number];
export const parseInterfaceLanguage = (value: unknown): InterfaceLanguage => interfaceLanguages.includes(value as InterfaceLanguage) ? value as InterfaceLanguage : 'system';

export async function saveUserLanguage(userId: string, preference: InterfaceLanguage) {
  if (!interfaceLanguages.includes(preference)) throw new Error('Unsupported interface language.');
  const client = getSupabaseClient();
  const { data: current, error: sessionError } = await client.auth.getSession();
  if (sessionError) throw sessionError;
  if (current.session?.user.id !== userId) throw new Error('Your account changed. Open Account again.');
  // Auth merges this key into the user's metadata; unrelated profile data stays intact.
  const { data, error } = await client.auth.updateUser({ data: { ui_language: preference } });
  if (error) throw error;
  if (data.user?.id !== userId) throw new Error('Your account changed. Open Account again.');
  return data.user;
}
