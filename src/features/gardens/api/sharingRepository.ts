/*
 * Lists, adds and removes the editors of a garden through list_garden_members, share_garden
 * and unshare_garden, which only the owner may call, and lets an editor leave a garden through
 * leave_garden. An editor is added by the email of an existing, confirmed account.
 * See docs/sharing.md, "Access implementation".
 */

import { gardenStorageError, storageErrorForCode } from '@/shared/errors/gardenErrors';
import type { CodeMessages, GardenStorageError } from '@/shared/errors/gardenErrors';
import { getSupabaseClient } from '@/shared/supabase/client';
import { errorCodes } from '@/shared/supabase/errorCodes';

export type GardenMember = { userId: string; email: string };

const sharingMessages: CodeMessages = {
  [errorCodes.notFound]: 'editor.unknownEmail',
  [errorCodes.invalidInput]: 'editor.ownerEmail',
  [errorCodes.notAllowed]: 'editor.sharingPermission',
};

export async function listGardenMembers(gardenId: string): Promise<GardenMember[]> {
  const { data, error } = await getSupabaseClient().rpc('list_garden_members', { p_garden_id: gardenId });
  if (error) throw sharingError(error);
  return (data as readonly { user_id: string; email: string }[]).map((member) => ({
    userId: member.user_id,
    email: member.email,
  }));
}

export async function shareGarden(gardenId: string, email: string): Promise<void> {
  const { error } = await getSupabaseClient().rpc('share_garden', { p_garden_id: gardenId, p_email: email.trim() });
  if (error) throw sharingError(error);
}

export async function unshareGarden(gardenId: string, userId: string): Promise<void> {
  const { error } = await getSupabaseClient().rpc('unshare_garden', { p_garden_id: gardenId, p_user_id: userId });
  if (error) throw sharingError(error);
}

/** The signed-in editor leaves the garden. Leaving one already left succeeds, so a retry is safe. */
export async function leaveGarden(gardenId: string): Promise<void> {
  const { error } = await getSupabaseClient().rpc('leave_garden', { p_garden_id: gardenId });
  if (error) throw gardenStorageError(error);
}

function sharingError(problem: unknown): GardenStorageError {
  return storageErrorForCode(problem, sharingMessages) ?? gardenStorageError(problem);
}
