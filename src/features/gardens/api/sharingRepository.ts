/*
 * Lists, adds and removes the editors of a garden through list_garden_members, share_garden
 * and unshare_garden, which only the owner may call, and lets an editor leave a garden through
 * leave_garden. An editor is added by the email of an existing, confirmed account.
 * See docs/sharing.md, "Access implementation".
 */

import { call } from '@/shared/supabase/database';
import { rowsOf, text } from '@/shared/supabase/rows';

import { gardenTexts, sharingTexts } from './gardenErrors';

export type GardenMember = { userId: string; email: string };

export async function listGardenMembers(gardenId: string): Promise<GardenMember[]> {
  const members = await call('list_garden_members', { p_garden_id: gardenId }, { texts: sharingTexts });
  return rowsOf(members).map((member) => ({ userId: text(member, 'user_id'), email: text(member, 'email') }));
}

export async function shareGarden(gardenId: string, email: string): Promise<void> {
  await call('share_garden', { p_garden_id: gardenId, p_email: email.trim() }, { texts: sharingTexts });
}

export async function unshareGarden(gardenId: string, userId: string): Promise<void> {
  await call('unshare_garden', { p_garden_id: gardenId, p_user_id: userId }, { texts: sharingTexts });
}

/** The signed-in editor leaves the garden. Leaving one already left succeeds, so a retry is safe. */
export async function leaveGarden(gardenId: string): Promise<void> {
  await call('leave_garden', { p_garden_id: gardenId }, { texts: gardenTexts });
}
