/*
 * Loads what the garden workspace shows: the drafts, the tasks and records, the seedbed
 * events and the garden as last recorded. A refresh started later wins, and the draft that
 * was open when the tab was left opens again once the first list read succeeds, unless another
 * draft was opened first.
 */

import { useEffect, useEffectEvent, useRef } from 'react';

import type { GardenDraft, GardenDraftSummary } from '@/domain/activities/gardenTimeline';
import type { Workspace } from '@/features/garden-workspace/types/workspaceTypes';
import { readDate, readTask } from '@/features/garden-workspace/utils/workspaceReads';
import { listDrafts, loadDraft } from '@/features/records/api/draftRepository';
import { loadRecord } from '@/features/records/api/recordRepository';
import { errorText, toDataError } from '@/shared/errors/dataError';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { dayKey } from '@/shared/units/days';

import type { InspectionMoves } from './useInspectionMoves';

export type WorkspaceRefresh = {
  /** Loads the work again. Without `updateInspection` the inspection stays as it is. */
  refresh: (options?: {
    initial?: boolean;
    updateInspection?: boolean;
    inspectCurrentLayout?: boolean;
  }) => Promise<void>;
  refreshDraftList: () => Promise<void>;
  /** Loads the work and the garden as recorded again, for the phone recap. */
  refreshPhone: () => void;
};

/** Loads the workspace's data, now and on request. */
export function useWorkspaceRefresh(ws: Workspace, { inspect, showDate }: InspectionMoves): WorkspaceRefresh {
  // The React Compiler cannot compile this: it uses a function above its declaration.
  'use no memo';
  const { t } = useI18n();
  const { props, metadata, phone, isAlive, fail } = ws;
  const refreshGeneration = useRef(0);
  const draftListGeneration = useRef(0);

  // The first load of a garden runs with that render's workspace; only the garden starts it.
  const loadGarden = useEffectEvent(() => void refresh({ initial: true }));
  useEffect(() => {
    loadGarden();
    // The counters are refs that live as long as the workspace: bumping them drops late answers.
    const counters = [refreshGeneration, draftListGeneration];
    return () => {
      for (const counter of counters) counter.current++;
    };
  }, [props.garden.id]);

  async function refreshDraftList() {
    const id = ++draftListGeneration.current;
    ws.setDraftListError('');
    try {
      const summaries = await listDrafts(metadata.id);
      if (!isAlive() || id !== draftListGeneration.current) return;
      // A draft opened meanwhile wins over the one the tab remembered.
      const draftId = ws.selectedDraft() ? undefined : ws.restoreDraftId;
      const restored = await rememberedDraft(summaries, { draftId, gardenId: metadata.id });
      if (!isAlive() || id !== draftListGeneration.current) return;
      ws.setDrafts(summaries);
      // A draft the person opened meanwhile stays. Else the asked one opens, or the list says why not.
      if (!ws.selectedDraft() && typeof restored === 'object') ws.adoptDraft(restored);
      else if (!ws.selectedDraft() && typeof restored === 'string') ws.reportUnopenedDraft(restored);
      ws.setRestoreDraftId(undefined);
      ws.setLoaded(true);
    } catch (problem) {
      if (!isAlive() || id !== draftListGeneration.current) return;
      const failure = toDataError(problem);
      ws.setDraftListError(errorText(failure, t));
      // Only the first read restores: a later one must not open it over the person's choice.
      ws.setRestoreDraftId(undefined);
    }
  }

  async function refresh({
    initial = false,
    updateInspection = true,
    inspectCurrentLayout = false,
  }: { initial?: boolean; updateInspection?: boolean; inspectCurrentLayout?: boolean } = {}) {
    const id = ++refreshGeneration.current;
    const inspectionRequest = ws.inspectionRequest();
    ws.setRefreshing(true);
    void refreshDraftList();
    const events = await ws.reads.readWork(initial);
    if (!isAlive() || id !== refreshGeneration.current) return;
    ws.setRefreshing(false);
    if (!events) return;
    // Every refresh reads the recorded garden again, so a failed read is retried by any of them.
    void ws.reads.readLatestRecord(events, initial).then((problem) => {
      if (problem && isAlive() && !phone) fail(problem);
    });
    if (!updateInspection || inspectionRequest !== ws.inspectionRequest()) return;
    const selected = ws.inspectionRef.current;
    if (inspectCurrentLayout) await inspect(() => readDate(metadata.id, dayKey(), events));
    else if (initial || selected.kind === 'empty') showDate(selected.date, events);
    else if (selected.kind === 'recorded' && events.some((value) => value.id === selected.event.id && !value.deleted)) {
      void inspect(async () => ({ ...selected, event: await loadRecord(metadata.id, selected.event.id) }));
    } else if (selected.kind === 'planned' || selected.kind === 'seedbed') void inspect(() => readTask(selected.task));
    else showDate(selected.date, events);
  }

  function refreshPhone() {
    void refresh();
  }

  return { refresh, refreshDraftList, refreshPhone };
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
