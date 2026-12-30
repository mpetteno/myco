/*
 * The reads the garden workspace asks for: when a garden opens, and on a refresh. Each reads the
 * drafts, the work, the seedbed and the garden as last recorded again, and its mode says what
 * becomes of the day shown. Only the refresh started last says when reading ends, and the
 * draft that was open when the tab was left opens again once the first list read succeeds,
 * unless another draft was opened first. When a read the store made on its own brings newer
 * work, the day shown follows it quietly, and the work shows with it: nothing shows that the
 * read runs, and a failure shows nothing. A click or a refresh meanwhile shows what it reads, and
 * the work held follows once it ends; after a failure, the next read of the work tries again.
 */

import { useEffect, useEffectEvent, useRef, useState } from 'react';

import type { GardenDraft, DraftListItem } from '@/domain/activities/drafts';
import type { ListedRecord } from '@/domain/records/records';
import type { UnopenedDraft } from '@/features/garden-workspace/types/workspaceModel';
import type { WorkspaceState, WorkspaceSteps } from '@/features/garden-workspace/types/workspaceTypes';
import { createNewestOnly } from '@/features/garden-workspace/utils/newestOnly';
import { readAgain, readDate, readFollowing } from '@/features/garden-workspace/utils/workspaceReads';
import { loadDraft } from '@/features/records/api/draftRepository';
import { localDay } from '@/shared/units/days';

import type { ActualStateMoves } from './useActualStateMoves';

// The parts of the workspace this hook reads.
type Parts = Pick<
  WorkspaceState,
  | 'answered'
  | 'drafts'
  | 'showFailure'
  | 'shownState'
  | 'shownStateRef'
  | 'isAlive'
  | 'garden'
  | 'pendingAt'
  | 'pendingRecords'
  | 'phoneLayout'
  | 'props'
  | 'readDrafts'
  | 'reads'
  | 'reportUnopenedDraft'
  | 'restoreDone'
  | 'restoreDraftId'
  | 'now'
  | 'send'
  | 'showStoredWork'
> &
  Pick<WorkspaceSteps, 'adoptDraft'>;

const refreshModes = ['keepDay', 'readDayAgain', 'todaysGarden'] as const;

/**
 * What a refresh does to the day shown: `keepDay` leaves it as it is; `readDayAgain` reads
 * it again, as its record, its activity or its day; `todaysGarden` shows the garden as recorded today.
 */
export type RefreshMode = (typeof refreshModes)[number];

export type WorkspaceRefresh = {
  /** Reads the work, the seedbed and the garden as last recorded again; `mode` says what becomes of the day shown. */
  refresh: (mode?: RefreshMode) => Promise<void>;
  /** A refresh is reading the work. */
  refreshing: boolean;
  refreshDraftList: () => Promise<void>;
  /** Reads the work and the garden as recorded again, for the phone recap. */
  refreshPhone: () => void;
};

/** Reads the workspace's data when the garden opens, and on request. */
export function useWorkspaceRefresh(
  workspace: Parts,
  { showState: inspect, showDate, dayRead }: ActualStateMoves,
): WorkspaceRefresh {
  const { props, garden, phoneLayout, pendingRecords, pendingAt, shownState, isAlive, showFailure } = workspace;
  const { reading } = dayRead;
  const { answered, restoreDraftId } = workspace;
  // The first load starts with the workspace.
  const [refreshing, setRefreshing] = useState(true);
  // Of the refreshes, and of the followings of new work, only the newest one's answer counts.
  const refreshes = useRef(createNewestOnly());
  const follows = useRef(createNewestOnly());
  // The reads of the work a refresh is waiting for: each shows the work it brings itself.
  const asked = useRef(0);

  // The draft the tab remembered opens on the list's first answer, whoever read it: the first
  // load, Try again, a refresh, or the store on a focus. A failed read is no answer, and a draft
  // the person opens meanwhile wins; the list says why the remembered one did not open.
  async function restoreDraft(summaries: readonly DraftListItem[], draftId: string) {
    const restored = workspace.now().openDraft?.saved
      ? undefined
      : await rememberedDraft(summaries, { draftId, gardenId: garden.id });
    if (!isAlive()) return;
    if (!workspace.now().openDraft?.saved && typeof restored === 'object') workspace.adoptDraft(restored);
    else if (!workspace.now().openDraft?.saved && typeof restored === 'string') workspace.reportUnopenedDraft(restored);
    // Only the first answer restores: a later one must not open it over the person's choice.
    workspace.restoreDone();
  }
  // Runs once an answer comes: the draft to open stays the same until the restore ends it.
  const restoreOnAnswer = useEffectEvent(() => {
    if (workspace.restoreDraftId !== undefined) void restoreDraft(workspace.drafts, workspace.restoreDraftId);
  });
  useEffect(() => {
    if (answered && restoreDraftId !== undefined) restoreOnAnswer();
  }, [answered, restoreDraftId]);

  // The first load shows the day the workspace starts on; a refresh does what its mode says.
  async function read(mode: RefreshMode | 'first') {
    const newest = refreshes.current.start();
    const day = dayRead.mark();
    void workspace.readDrafts(mode === 'first');
    asked.current++;
    const records = await workspace.reads.readWork(mode === 'first');
    asked.current--;
    if (!isAlive() || !newest()) return;
    setRefreshing(false);
    if (!records) return;
    workspace.showStoredWork();
    // Every read of the work reads the recorded garden again, so a failed read is retried by any of them.
    void workspace.reads.readLatestRecord(records, mode === 'first').then((problem) => {
      if (problem && isAlive() && !phoneLayout) showFailure(problem);
    });
    if (mode === 'keepDay' || dayRead.movedSince(day)) return;
    const history = workspace.reads.historyOf(records);
    if (mode === 'todaysGarden') return inspect(() => readDate(localDay(), history));
    const selected = workspace.shownStateRef.current;
    const again = mode === 'first' ? undefined : readAgain(selected, history);
    if (again) void inspect(again);
    else showDate(selected.date, records);
  }

  function refresh(mode: RefreshMode = 'readDayAgain') {
    setRefreshing(true);
    return read(mode);
  }

  // The day shown follows the newer work, unless another read of the day or of the work runs:
  // the work stays held until it ends. The work shows with the day's answer, while nothing else
  // was shown; a failure, or another state shown meanwhile, leaves it held.
  function followWork(stored: readonly ListedRecord[]) {
    const newest = follows.current.start();
    if (asked.current > 0 || refreshing || reading) return;
    const selected = workspace.shownStateRef.current;
    const mark = dayRead.mark();
    const day = readFollowing(selected, workspace.reads.historyOf(stored))();
    void Promise.all([day, workspace.reads.fetchLatestRecord(stored)]).then(
      ([next]) => {
        if (!isAlive() || !newest()) return;
        if (dayRead.movedSince(mark) || selected !== workspace.shownStateRef.current) return;
        workspace.send({ type: 'stateShown', shownState: next });
        workspace.showStoredWork();
      },
      () => {},
    );
  }

  const follow = useEffectEvent(() => {
    if (workspace.pendingRecords) followWork(workspace.pendingRecords);
  });
  // Held work follows when the store reads it, and again once a refresh, a read of the day or
  // another state shown has ended.
  useEffect(() => {
    if (pendingRecords) follow();
  }, [pendingRecords, pendingAt, refreshing, reading, shownState]);

  // The first load of a garden runs with that render's workspace; only the garden starts it.
  const firstLoad = useEffectEvent(() => void read('first'));
  useEffect(() => {
    firstLoad();
    // The counts live as long as the workspace: when its garden goes, late answers are dropped.
    const counts = [refreshes.current, follows.current];
    return () => {
      for (const count of counts) count.drop();
    };
  }, [props.garden.id]);

  return {
    refresh,
    refreshing,
    refreshDraftList: async () => {
      await workspace.readDrafts(false);
    },
    refreshPhone: () => void refresh(),
  };
}

// The draft the address named, or the tab remembered, when it is still open and in this
// garden; else why it cannot be opened: it is closed, or it is gone. Nothing when no draft
// was asked for, or when reading it failed: the list of drafts shows either way.
async function rememberedDraft(
  summaries: readonly DraftListItem[],
  { draftId, gardenId }: { draftId: string | undefined; gardenId: string },
): Promise<GardenDraft | UnopenedDraft | undefined> {
  if (draftId === undefined) return undefined;
  const remembered = summaries.find((value) => value.id === draftId);
  if (!remembered) return 'gone';
  if (remembered.closedAt) return 'closed';
  try {
    const value = await loadDraft(remembered.id);
    if (value.gardenId !== gardenId) return 'gone';
    return value.closedAt ? 'closed' : value;
  } catch {
    // The list of drafts remains available when the remembered draft cannot be opened.
  }
  return undefined;
}
