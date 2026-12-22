/*
 * The reads the garden workspace asks for: when a garden opens, and on a refresh. Each reads the
 * drafts, the work, the seedbed and the garden as last recorded again, and its mode says what
 * becomes of the inspected day. Only the refresh started last says when reading ends, and the
 * draft that was open when the tab was left opens again once the first list read succeeds,
 * unless another draft was opened first. When a read the store made on its own brings newer
 * work, the inspected day follows it quietly, and the work shows with it: nothing shows that the
 * read runs, and a failure shows nothing. A click or a refresh meanwhile shows what it reads, and
 * the work held follows once it ends; after a failure, the next read of the work tries again.
 */

import { useEffect, useEffectEvent, useRef, useState } from 'react';

import type { ListedRecord } from '@/domain/activities/activities';
import type { GardenDraft, GardenDraftSummary } from '@/domain/activities/gardenTimeline';
import type { WorkspaceState, WorkspaceSteps } from '@/features/garden-workspace/types/workspaceTypes';
import { readAgain, readDate, readFollowing } from '@/features/garden-workspace/utils/workspaceReads';
import { loadDraft } from '@/features/records/api/draftRepository';
import { localDay } from '@/shared/units/days';

import type { InspectionMoves } from './useInspectionMoves';

// The parts of the workspace this hook reads.
type Parts = Pick<
  WorkspaceState,
  | 'answered'
  | 'drafts'
  | 'fail'
  | 'inspection'
  | 'inspectionRef'
  | 'isAlive'
  | 'metadata'
  | 'pendingAt'
  | 'pendingRecords'
  | 'phone'
  | 'props'
  | 'readDrafts'
  | 'reads'
  | 'reportUnopenedDraft'
  | 'restoreDone'
  | 'restoreDraftId'
  | 'selectedDraft'
  | 'send'
  | 'showStoredWork'
> &
  Pick<WorkspaceSteps, 'adoptDraft'>;

/**
 * What a refresh does to the inspected day: `keepDay` leaves it as it is; `readDayAgain` reads
 * it again, as its record, its activity or its day; `todaysGarden` shows the garden as recorded today.
 */
export type RefreshMode = 'keepDay' | 'readDayAgain' | 'todaysGarden';

export type WorkspaceRefresh = {
  /** Reads the work, the seedbed and the garden as last recorded again; `mode` says what becomes of the inspected day. */
  refresh: (mode?: RefreshMode) => Promise<void>;
  /** A refresh is reading the work. */
  refreshing: boolean;
  refreshDraftList: () => Promise<void>;
  /** Reads the work and the garden as recorded again, for the phone recap. */
  refreshPhone: () => void;
};

/** Reads the workspace's data when the garden opens, and on request. */
export function useWorkspaceRefresh(ws: Parts, { inspect, showDate, dayRead }: InspectionMoves): WorkspaceRefresh {
  const { props, metadata, phone, pendingRecords, pendingAt, inspection, isAlive, fail } = ws;
  const { reading } = dayRead;
  const { answered, restoreDraftId } = ws;
  // The first load starts with the workspace.
  const [refreshing, setRefreshing] = useState(true);
  const refreshGeneration = useRef(0);
  const followGeneration = useRef(0);
  // The reads of the work a refresh is waiting for: each shows the work it brings itself.
  const asked = useRef(0);

  // The draft the tab remembered opens on the list's first answer, whoever read it: the first
  // load, Try again, a refresh, or the store on a focus. A failed read is no answer, and a draft
  // the person opens meanwhile wins; the list says why the remembered one did not open.
  async function restoreDraft(summaries: readonly GardenDraftSummary[], draftId: string) {
    const restored = ws.selectedDraft()
      ? undefined
      : await rememberedDraft(summaries, { draftId, gardenId: metadata.id });
    if (!isAlive()) return;
    if (!ws.selectedDraft() && typeof restored === 'object') ws.adoptDraft(restored);
    else if (!ws.selectedDraft() && typeof restored === 'string') ws.reportUnopenedDraft(restored);
    // Only the first answer restores: a later one must not open it over the person's choice.
    ws.restoreDone();
  }
  // Runs once an answer comes: the draft to open stays the same until the restore ends it.
  const restoreOnAnswer = useEffectEvent(() => {
    if (ws.restoreDraftId !== undefined) void restoreDraft(ws.drafts, ws.restoreDraftId);
  });
  useEffect(() => {
    if (answered && restoreDraftId !== undefined) restoreOnAnswer();
  }, [answered, restoreDraftId]);

  // The first load shows the day the workspace starts on; a refresh does what its mode says.
  async function read(mode: RefreshMode | 'first') {
    const id = ++refreshGeneration.current;
    const day = dayRead.mark();
    void ws.readDrafts(mode === 'first');
    asked.current++;
    const records = await ws.reads.readWork(mode === 'first');
    asked.current--;
    if (!isAlive() || id !== refreshGeneration.current) return;
    setRefreshing(false);
    if (!records) return;
    ws.showStoredWork();
    // Every read of the work reads the recorded garden again, so a failed read is retried by any of them.
    void ws.reads.readLatestRecord(records, mode === 'first').then((problem) => {
      if (problem && isAlive() && !phone) fail(problem);
    });
    if (mode === 'keepDay' || dayRead.movedSince(day)) return;
    if (mode === 'todaysGarden') return inspect(() => readDate(metadata.id, localDay(), records));
    const selected = ws.inspectionRef.current;
    const again = mode === 'first' ? undefined : readAgain(metadata.id, selected, records);
    if (again) void inspect(again);
    else showDate(selected.date, records);
  }

  function refresh(mode: RefreshMode = 'readDayAgain') {
    setRefreshing(true);
    return read(mode);
  }

  // The inspected day follows the newer work, unless another read of the day or of the work runs:
  // the work stays held until it ends. The work shows with the day's answer, while nothing else
  // was inspected; a failure, or another inspection meanwhile, leaves it held.
  function followWork(stored: readonly ListedRecord[]) {
    const id = ++followGeneration.current;
    if (asked.current > 0 || refreshing || reading) return;
    const selected = ws.inspectionRef.current;
    const mark = dayRead.mark();
    const day = readFollowing(metadata.id, selected, stored)();
    void Promise.all([day, ws.reads.fetchLatestRecord(stored)]).then(
      ([next]) => {
        if (!isAlive() || id !== followGeneration.current) return;
        if (dayRead.movedSince(mark) || selected !== ws.inspectionRef.current) return;
        ws.send({ type: 'inspected', inspection: next });
        ws.showStoredWork();
      },
      () => {},
    );
  }

  const follow = useEffectEvent(() => {
    if (ws.pendingRecords) followWork(ws.pendingRecords);
  });
  // Held work follows when the store reads it, and again once a refresh, a read of the day or
  // another inspection has ended.
  useEffect(() => {
    if (pendingRecords) follow();
  }, [pendingRecords, pendingAt, refreshing, reading, inspection]);

  // The first load of a garden runs with that render's workspace; only the garden starts it.
  const firstLoad = useEffectEvent(() => void read('first'));
  useEffect(() => {
    firstLoad();
    // The counters are refs that live as long as the workspace: bumping them drops late answers.
    const counters = [refreshGeneration, followGeneration];
    return () => {
      for (const counter of counters) counter.current++;
    };
  }, [props.garden.id]);

  return {
    refresh,
    refreshing,
    refreshDraftList: async () => {
      await ws.readDrafts(false);
    },
    refreshPhone: () => void refresh(),
  };
}

// The draft the address named, or the tab remembered, when it is still open and in this
// garden; else why it cannot be opened: it is closed, or it is gone. Nothing when no draft
// was asked for, or when reading it failed: the list of drafts shows either way.
async function rememberedDraft(
  summaries: readonly GardenDraftSummary[],
  { draftId, gardenId }: { draftId: string | undefined; gardenId: string },
): Promise<GardenDraft | 'closed' | 'gone' | undefined> {
  if (draftId === undefined) return undefined;
  const remembered = summaries.find((value) => value.id === draftId);
  if (!remembered) return 'gone';
  if (remembered.closedAt) return 'closed';
  try {
    const value = await loadDraft(remembered.id);
    if (value.gardenId !== gardenId) return 'gone';
    return value.closedAt ? 'closed' : value;
  } catch {
    // The picker remains available when the remembered draft cannot be opened.
  }
  return undefined;
}
