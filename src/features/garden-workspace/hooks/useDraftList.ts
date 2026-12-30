/*
 * The list of drafts of the garden workspace. It comes from the store's query, read while the
 * workspace is shown, so the store reads it again when the window gets its focus back once it
 * is a minute old; a save puts what it answered in the list's copy, and has the list read again
 * when drafts made later may have followed it. The open draft and the
 * correction are in the workspace's model (useWorkspaceModel.ts).
 */

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { use, useState } from 'react';

import { withListedCreator } from '@/domain/activities/drafts';
import type { DraftListItem } from '@/domain/activities/drafts';
import type { UnopenedDraft } from '@/features/garden-workspace/types/workspaceModel';
import type { WorkspaceDraftList } from '@/features/garden-workspace/types/workspaceTypes';
import { readNow, settled, shownFailure } from '@/features/garden-workspace/utils/askedReads';
import type { Failure } from '@/features/garden-workspace/utils/askedReads';
import { draftsKey, draftsQuery } from '@/features/records/api/queries';
import { errorText } from '@/shared/errors/dataError';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { ScreenShownScope } from '@/shared/navigation/ScreenShownScope';

type Summaries = readonly DraftListItem[];

const NO_DRAFTS: Summaries = [];

/** The drafts of the garden, and the one to open again once they load. */
export function useDraftList(gardenId: string, restoredDraftId: string | undefined): WorkspaceDraftList {
  const { t } = useI18n();
  const shown = use(ScreenShownScope);
  const client = useQueryClient();
  const list = useQuery({ ...draftsQuery(gardenId), enabled: shown });
  const [asked, setAsked] = useState<Failure>();
  const [restoreDraftId, setRestoreDraftId] = useState(restoredDraftId);
  const [unopenedDraft, setUnopenedDraft] = useState<UnopenedDraft>();
  // While a read runs with nothing to show, the list says it is loading.
  const failure = list.isFetching && list.data === undefined ? undefined : shownFailure(list, asked);

  function changeList(change: (current: Summaries) => Summaries) {
    // What a save answered is no newer read: the copy stays as old as its last read.
    const updatedAt = client.getQueryState(draftsKey(gardenId))?.dataUpdatedAt;
    client.setQueryData<Summaries>(draftsKey(gardenId), (current) => current && change(current), { updatedAt });
  }

  async function readDrafts(first: boolean) {
    // The asked read's failure goes while it reads again.
    setAsked(undefined);
    const read = await settled(
      readNow(client, { queryKey: draftsKey(gardenId), exact: true }, first).then(() =>
        client.fetchQuery(draftsQuery(gardenId)),
      ),
    );
    setAsked(read.failure);
    return read.value;
  }

  return {
    drafts: list.data ?? NO_DRAFTS,
    answered: list.data !== undefined,
    loaded: list.data !== undefined && restoreDraftId === undefined,
    draftListError: failure ? errorText(failure, t) : '',
    restoreDraftId,
    restoreDone: () => setRestoreDraftId(undefined),
    unopenedDraft,
    reportUnopenedDraft: (reason) => setUnopenedDraft(reason),
    draftListed: (draft) => {
      const listed = client.getQueryData<Summaries>(draftsKey(gardenId));
      const before = listed?.find((item) => item.id === draft.id);
      changeList((current) =>
        current.some((item) => item.id === draft.id)
          ? current.map((item) => (item.id === draft.id ? withListedCreator(draft, item) : item))
          : [...current, withListedCreator(draft, undefined)],
      );
      // The drafts made after one that was saved may have followed it to a new version.
      const later = (item: DraftListItem) => !item.closedAt && item.createdAt > draft.createdAt;
      if (before && before.version !== draft.version && listed?.some(later))
        void client.invalidateQueries({ queryKey: draftsKey(gardenId) });
    },
    draftUnlisted: (id) => changeList((current) => current.filter((item) => item.id !== id)),
    readDrafts,
  };
}
