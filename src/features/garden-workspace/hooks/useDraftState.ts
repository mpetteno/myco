/*
 * The drafts of the garden workspace: the list, the draft open in the editor, and the recorded
 * layout being corrected. The list comes from the store's query, read while the workspace is
 * shown, so the store reads it again when the window gets its focus back once it is a minute
 * old; a save puts what it answered in the list's copy. The open draft is held once, as it was
 * opened and as it was last saved; it and the correction are also kept in refs, because a
 * request that ends later needs them as they are now.
 */

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { use, useEffect, useRef, useState } from 'react';

import { sameDocument, withListedCreator } from '@/domain/activities/gardenTimeline';
import type { GardenDraft, GardenDraftSummary } from '@/domain/activities/gardenTimeline';
import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import type { GardenCorrection } from '@/features/actual-state/utils/gardenInspection';
import type {
  WorkspaceCorrection,
  WorkspaceDraft,
  WorkspaceDraftList,
} from '@/features/garden-workspace/types/workspaceTypes';
import { readNow, settled, shownFailure } from '@/features/garden-workspace/utils/askedReads';
import type { Failure } from '@/features/garden-workspace/utils/askedReads';
import type { HistoryDraftBridge } from '@/features/layout-editor/garden/types/editorBridge';
import { draftsKey, draftsQuery } from '@/features/records/api/queries';
import { errorText } from '@/shared/errors/dataError';
import { useLatest } from '@/shared/hooks/useLatest';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { ScreenShownScope } from '@/shared/navigation/ScreenShownScope';

type Summaries = readonly GardenDraftSummary[];

const NO_DRAFTS: Summaries = [];

// The open draft as the editor opened it, and as it was last saved.
type OpenDraft = { opened: GardenDraft; saved: GardenDraft };

/** The drafts of the garden, and the one to open again once they load. */
export function useDraftList(gardenId: string, restoredDraftId: string | undefined): WorkspaceDraftList {
  const { t } = useI18n();
  const shown = use(ScreenShownScope);
  const client = useQueryClient();
  const list = useQuery({ ...draftsQuery(gardenId), enabled: shown });
  const [asked, setAsked] = useState<Failure>();
  const [restoreDraftId, setRestoreDraftId] = useState(restoredDraftId);
  const [unopenedDraft, setUnopenedDraft] = useState<'closed' | 'gone'>();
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
    draftListed: (draft) =>
      changeList((current) =>
        current.some((item) => item.id === draft.id)
          ? current.map((item) => (item.id === draft.id ? withListedCreator(draft, item) : item))
          : [...current, withListedCreator(draft, undefined)],
      ),
    draftUnlisted: (id) => changeList((current) => current.filter((item) => item.id !== id)),
    readDrafts,
  };
}

/** The draft open in the editor, the bed it opens on, and the editor's bridge to it. */
export function useDraftSelection(): WorkspaceDraft {
  const [open, setOpen] = useState<OpenDraft>();
  const [bedToOpen, setBedToOpen] = useState<{ id: string }>();
  const [editorRevision, setEditorRevision] = useState(0);
  // The open draft at once, for the reads after an await: the state shows from the next render.
  const latest = useRef<OpenDraft>(undefined);
  const editor = useRef<HistoryDraftBridge>(null);

  function hold(value: OpenDraft | undefined) {
    latest.current = value;
    setOpen(value);
  }

  return {
    draft: open?.opened,
    bedToOpen,
    editorRevision,
    editor,
    selectedDraft: () => latest.current?.saved,
    draftOpened: (value, bedId) => {
      hold({ opened: value, saved: value });
      setBedToOpen(bedId && value.document.beds.some((bed) => bed.id === bedId) ? { id: bedId } : undefined);
      setEditorRevision((previous) => previous + 1);
    },
    openDraftSaved: (value) => {
      const current = latest.current;
      if (current?.saved.id !== value.id) return;
      // A rename shows its title; the editor keeps the draft it opened.
      const opened = current.opened.title === value.title ? current.opened : { ...current.opened, title: value.title };
      hold({ opened, saved: value });
    },
    openDraftGone: () => {
      hold(undefined);
      setBedToOpen(undefined);
    },
    bedOpened: (id) => setBedToOpen(id === undefined ? undefined : { id }),
  };
}

/** A recorded layout being corrected, and whether it has changes to lose: closing the tab then asks first. */
export function useCorrection(): WorkspaceCorrection {
  const [correction, setCorrection] = useState<GardenCorrection>();
  const correctionRef = useLatest(correction);
  const corrector = useRef<HistoryDraftBridge>(null);
  const correctionDirty = useRef(false);
  const correctionValid = useRef(true);

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (correctionRef.current && (correctionDirty.current || !correctionValid.current)) {
        event.preventDefault();
        event.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [correctionRef]);

  function correctionUnsaved() {
    return correctionDirty.current || !correctionValid.current;
  }
  function isCorrectionDirty() {
    return correctionDirty.current;
  }
  function setCorrectionValid(valid: boolean) {
    correctionValid.current = valid;
  }
  // A correction of `event` starts with nothing changed, under a key of its own, so its editor starts afresh.
  function correctionOpened(event: GardenCorrection['event']) {
    correctionDirty.current = false;
    correctionValid.current = true;
    setCorrection({ key: `${event.id}:${event.eventVersion}:${crypto.randomUUID()}`, event });
  }
  function clearCorrection() {
    setCorrection(undefined);
    correctionRef.current = undefined;
    correctionDirty.current = false;
    correctionValid.current = true;
  }
  function correctionSaved(current: SavedGarden) {
    correctionDirty.current = !!correctionRef.current && !sameDocument(current, correctionRef.current.event.document);
  }

  return {
    correction,
    correctionOpened,
    correctionRef,
    corrector,
    correctionUnsaved,
    isCorrectionDirty,
    setCorrectionValid,
    clearCorrection,
    correctionSaved,
  };
}
