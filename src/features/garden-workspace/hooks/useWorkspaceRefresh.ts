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

import type { GardenDraft, GardenDraftSummary } from '@/domain/activities/gardenTimeline';
import type { WorkEvent } from '@/domain/activities/workModel';
import type { Workspace } from '@/features/garden-workspace/types/workspaceTypes';
import { readAgain, readDate, readFollowing } from '@/features/garden-workspace/utils/workspaceReads';
import { listDrafts, loadDraft } from '@/features/records/api/draftRepository';
import { errorText, toDataError } from '@/shared/errors/dataError';
import type { Translator } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { dayKey } from '@/shared/units/days';

import type { InspectionMoves } from './useInspectionMoves';

/**
 * What a refresh does to the inspected day: `keepDay` leaves it as it is; `readDayAgain` reads
 * it again, as its record, its task or its day; `todaysGarden` shows the garden as recorded today.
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
export function useWorkspaceRefresh(ws: Workspace, { inspect, showDate }: InspectionMoves): WorkspaceRefresh {
  const { t } = useI18n();
  const { props, metadata, phone, pendingEvents, pendingAt, reading, inspection, isAlive, fail } = ws;
  // The first load starts with the workspace.
  const [refreshing, setRefreshing] = useState(true);
  const refreshGeneration = useRef(0);
  const draftListGeneration = useRef(0);
  const followGeneration = useRef(0);
  // The reads of the work a refresh is waiting for: each shows the work it brings itself.
  const asked = useRef(0);

  function refreshDraftList() {
    const id = ++draftListGeneration.current;
    ws.setDraftListError('');
    return readDraftList(ws, metadata.id, () => isAlive() && id === draftListGeneration.current, t);
  }

  // The first load shows the day the workspace starts on; a refresh does what its mode says.
  async function read(mode: RefreshMode | 'first') {
    const id = ++refreshGeneration.current;
    const inspectionRequest = ws.inspectionRequest();
    void refreshDraftList();
    asked.current++;
    const events = await ws.reads.readWork(mode === 'first');
    asked.current--;
    if (!isAlive() || id !== refreshGeneration.current) return;
    setRefreshing(false);
    if (!events) return;
    ws.showStoredWork();
    // Every read of the work reads the recorded garden again, so a failed read is retried by any of them.
    void ws.reads.readLatestRecord(events, mode === 'first').then((problem) => {
      if (problem && isAlive() && !phone) fail(problem);
    });
    if (mode === 'keepDay' || inspectionRequest !== ws.inspectionRequest()) return;
    if (mode === 'todaysGarden') return inspect(() => readDate(metadata.id, dayKey(), events));
    const selected = ws.inspectionRef.current;
    const again = mode === 'first' ? undefined : readAgain(metadata.id, selected, events);
    if (again) void inspect(again);
    else showDate(selected.date, events);
  }

  function refresh(mode: RefreshMode = 'readDayAgain') {
    setRefreshing(true);
    return read(mode);
  }

  // The inspected day follows the newer work, unless another read of the day or of the work runs:
  // the work stays held until it ends. The work shows with the day's answer, while nothing else
  // was inspected; a failure, or another inspection meanwhile, leaves it held.
  function followWork(stored: readonly WorkEvent[]) {
    const id = ++followGeneration.current;
    if (asked.current > 0 || refreshing || ws.reading) return;
    const selected = ws.inspectionRef.current;
    const request = ws.inspectionRequest();
    const day = readFollowing(metadata.id, selected, stored)();
    void Promise.all([day, ws.reads.fetchLatestRecord(stored)]).then(
      ([next]) => {
        if (!isAlive() || id !== followGeneration.current) return;
        if (request !== ws.inspectionRequest() || selected !== ws.inspectionRef.current) return;
        ws.send({ type: 'inspected', inspection: next });
        ws.showStoredWork();
      },
      () => {},
    );
  }

  const follow = useEffectEvent(() => {
    if (ws.pendingEvents) followWork(ws.pendingEvents);
  });
  // Held work follows when the store reads it, and again once a refresh, a read of the day or
  // another inspection has ended.
  useEffect(() => {
    if (pendingEvents) follow();
  }, [pendingEvents, pendingAt, refreshing, reading, inspection]);

  // The first load of a garden runs with that render's workspace; only the garden starts it.
  const firstLoad = useEffectEvent(() => void read('first'));
  useEffect(() => {
    firstLoad();
    // The counters are refs that live as long as the workspace: bumping them drops late answers.
    const counters = [refreshGeneration, draftListGeneration, followGeneration];
    return () => {
      for (const counter of counters) counter.current++;
    };
  }, [props.garden.id]);

  return { refresh, refreshing, refreshDraftList, refreshPhone: () => void refresh() };
}

// Reads the drafts of `gardenId` and shows them, while `current` says the answer is still
// wanted: the draft the tab remembered opens, unless a draft was opened meanwhile.
async function readDraftList(ws: Workspace, gardenId: string, current: () => boolean, t: Translator) {
  try {
    const summaries = await listDrafts(gardenId);
    if (!current()) return;
    // A draft opened meanwhile wins over the one the tab remembered.
    const draftId = ws.selectedDraft() ? undefined : ws.restoreDraftId;
    const restored = await rememberedDraft(summaries, { draftId, gardenId });
    if (!current()) return;
    ws.setDrafts(summaries);
    // A draft the person opened meanwhile stays. Else the asked one opens, or the list says why not.
    if (!ws.selectedDraft() && typeof restored === 'object') ws.adoptDraft(restored);
    else if (!ws.selectedDraft() && typeof restored === 'string') ws.reportUnopenedDraft(restored);
    ws.setRestoreDraftId(undefined);
    ws.setLoaded(true);
  } catch (problem) {
    if (!current()) return;
    ws.setDraftListError(errorText(toDataError(problem), t));
    // Only the first read restores: a later one must not open it over the person's choice.
    ws.setRestoreDraftId(undefined);
  }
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
