/*
 * Who a garden's owner shares it with, and the changes to it: the editors read through their
 * query, an editor added by email or one removed through useSave, and the list read again as
 * part of the change, so a failed read after it shows too. The list on screen stays while it is
 * read again. Only the owner reads it. See docs/sharing.md.
 */

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { membersKey, membersQuery } from '@/features/gardens/api/queries';
import { shareGarden, unshareGarden } from '@/features/gardens/api/sharingRepository';
import type { GardenMember } from '@/features/gardens/api/sharingRepository';
import type { DataError } from '@/shared/errors/dataError';
import { toDataError } from '@/shared/errors/dataError';
import { useSave } from '@/shared/hooks/useSave';
import type { TranslationKey } from '@/shared/i18n/i18n';

// A change to who may edit: an editor added by email, or one removed.
type AccessChange = { readonly email: string } | { readonly userId: string };

/** The editors once read, the state of their read and of a change, and the changes. */
export type GardenSharing = {
  /** The editors as last read; none before the first read answers. */
  readonly members: readonly GardenMember[] | undefined;
  /** A first read, or one asked again after a failure, is on its way. */
  readonly reading: boolean;
  /** A change, with the read after it, is on its way. */
  readonly pending: boolean;
  /** Why the list could not be read, or why the last change failed. */
  readonly error: DataError | undefined;
  /** What the last change did, once it was made. */
  readonly notice: TranslationKey | undefined;
  /** The email typed for the editor to add. */
  readonly email: string;
  readonly typeEmail: (email: string) => void;
  /** Adds the editor whose email is typed; the field empties once they are added. */
  readonly add: () => Promise<void>;
  readonly remove: (userId: string) => Promise<void>;
  /** Reads the list again after it could not be read. */
  readonly retry: () => void;
};

export function useGardenSharing(gardenId: string, isOwner: boolean): GardenSharing {
  const client = useQueryClient();
  const read = useQuery({ ...membersQuery(gardenId), enabled: isOwner });
  const [email, setEmail] = useState('');
  const [notice, setNotice] = useState<TranslationKey>();
  const access = useSave<AccessChange, void>({
    name: 'garden sharing',
    save: async (wanted) => {
      if ('email' in wanted) {
        await shareGarden(gardenId, wanted.email);
        setEmail('');
      } else await unshareGarden(gardenId, wanted.userId);
      setNotice('email' in wanted ? 'editor.editorAdded' : 'editor.accessRemoved');
      await client.refetchQueries({ queryKey: membersKey(gardenId), exact: true }, { throwOnError: true });
    },
  });
  const reading = isOwner && (read.isPending || (read.isError && read.isFetching));
  const readFailure = read.isError && !reading ? toDataError(read.error) : undefined;

  async function change(wanted: AccessChange) {
    if (access.pending) return;
    access.clear();
    setNotice(undefined);
    await access.run(wanted);
  }

  return {
    members: read.data,
    reading,
    pending: access.pending,
    error: access.failure ?? readFailure,
    notice,
    email,
    typeEmail: (typed) => setEmail(typed),
    add: () => change({ email }),
    remove: (userId) => change({ userId }),
    retry: () => {
      access.clear();
      void read.refetch();
    },
  };
}
