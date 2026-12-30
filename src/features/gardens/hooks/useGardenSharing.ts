/*
 * Who a garden's owner shares it with, and the changes to it: the editors read through their
 * query while the screen is shown, an editor added by email through useSave, one removed through
 * the question's own save, and the list read again after the change, as Refresh reads it, so a failed read after either shows
 * until a read answers. A read the store makes on its own fails quietly while a list is shown,
 * and the list on screen stays while it is read again. Only the owner reads it. See
 * docs/sharing.md.
 */

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useContext, useState } from 'react';

import { membersKey, membersQuery } from '@/features/gardens/api/queries';
import { shareGarden, unshareGarden } from '@/features/gardens/api/sharingRepository';
import type { GardenMember } from '@/features/gardens/api/sharingRepository';
import type { DataError } from '@/shared/errors/dataError';
import { toDataError } from '@/shared/errors/dataError';
import { useSave } from '@/shared/hooks/useSave';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { ScreenShownScope } from '@/shared/navigation/ScreenShownScope';

/** The editors once read, the state of their read and of a change, and the changes. */
export type GardenSharing = {
  /** The editors as last read; none before the first read answers. */
  readonly members: readonly GardenMember[] | undefined;
  /** A first read, or one asked for with Refresh, is on its way. */
  readonly reading: boolean;
  /** A change, with the read after it, is on its way. */
  readonly pending: boolean;
  /** Why the last change failed, why the list asked for could not be read, or why there is none to show. */
  readonly error: DataError | undefined;
  /** What the last change did, once it was made. */
  readonly notice: TranslationKey | undefined;
  /** The email typed for the editor to add. */
  readonly email: string;
  readonly typeEmail: (email: string) => void;
  /** Adds the editor whose email is typed; the field empties once they are added. */
  readonly add: () => Promise<void>;
  /** Removes an editor and answers once the list was read again. Rejects when the removal is refused. */
  readonly remove: (userId: string) => Promise<void>;
  /** Reads the list again after it could not be read. */
  readonly retry: () => void;
};

export function useGardenSharing(gardenId: string, isOwner: boolean): GardenSharing {
  const client = useQueryClient();
  const shown = useContext(ScreenShownScope);
  const read = useQuery({ ...membersQuery(gardenId), enabled: isOwner && shown });
  const [email, setEmail] = useState('');
  const [notice, setNotice] = useState<TranslationKey>();
  const access = useSave<string, void>({
    name: 'garden sharing',
    save: async (added) => {
      await shareGarden(gardenId, added);
      setEmail('');
      setNotice('editor.editorAdded');
    },
  });
  const readList = () => client.refetchQueries({ queryKey: membersKey(gardenId), exact: true }, { throwOnError: true });
  // The list read again after a change, and the one Refresh asks for.
  const rereading = useSave<void, void>({ name: 'garden sharing read after a change', save: readList });
  const refreshing = useSave<void, void>({ name: 'garden sharing refresh', save: readList });
  const reading = isOwner && (read.isPending || refreshing.pending);
  // A failed read asked for shows while the list's read stays failed; with no list, any does.
  const askedFailure = read.isError ? (rereading.failure ?? refreshing.failure) : undefined;
  const readFailure = read.isError && read.data === undefined && !read.isFetching ? toDataError(read.error) : undefined;

  // A change starts without what the last one said.
  function startChange() {
    access.clear();
    rereading.clear();
    refreshing.clear();
    setNotice(undefined);
  }

  async function add() {
    if (access.pending || rereading.pending) return;
    startChange();
    const outcome = await access.run(email);
    if (outcome.status === 'saved') await rereading.run();
  }

  async function remove(userId: string) {
    startChange();
    await unshareGarden(gardenId, userId);
    setNotice('editor.accessRemoved');
    await rereading.run();
  }

  return {
    members: read.data,
    reading,
    pending: access.pending || rereading.pending,
    error: access.failure ?? askedFailure ?? readFailure,
    notice,
    email,
    typeEmail: (typed) => setEmail(typed),
    add,
    remove,
    retry: () => {
      access.clear();
      rereading.clear();
      void refreshing.run();
    },
  };
}
