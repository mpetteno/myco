/*
 * Loads what the garden workspace shows: the drafts, the tasks and records, the seedbed
 * events and the garden as last recorded. A refresh started later wins, and the draft that
 * was open when the tab was left opens again once the list loads.
 */

import { useEffect, useRef } from 'react';

import { latestRecorded } from '@/domain/activities/gardenTimeline';
import type { GardenDraft } from '@/domain/activities/gardenTimeline';
import { dayKey } from '@/domain/records/gardenHistory';
import { loadTimelineWork } from '@/features/actual-state/api/activityRepository';
import { listDrafts, loadDraft } from '@/features/actual-state/api/draftRepository';
import { loadGardenEvent } from '@/features/actual-state/api/historyRepository';
import { timelineError } from '@/features/actual-state/api/timelineRepository';
import type { Workspace } from '@/features/garden-workspace/types/workspaceTypes';
import { readDate, readTask } from '@/features/garden-workspace/utils/workspaceReads';
import { loadRecordedSeedbed } from '@/features/seedbed/api/recordedSeedbedRepository';
import { storageErrorText } from '@/shared/errors/gardenErrors';
import { useI18n } from '@/shared/i18n/I18nProvider';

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
  const { t } = useI18n();
  const { props, metadata, events, workLoaded, workError, phone, actualAttempt, isAlive, fail } = ws;
  const refreshGeneration = useRef(0);
  const draftListGeneration = useRef(0);

  useEffect(() => {
    void refresh({ initial: true });
    return () => {
      refreshGeneration.current++;
      draftListGeneration.current++;
    };
  }, [props.garden.id]);

  async function refreshDraftList() {
    const id = ++draftListGeneration.current;
    ws.setDraftListError('');
    try {
      const summaries = await listDrafts(metadata.id);
      if (!isAlive() || id !== draftListGeneration.current) return;
      const remembered = summaries.find((value) => value.id === ws.restoreDraftId && !value.closedAt);
      let restored: GardenDraft | undefined;
      if (remembered) {
        try {
          const value = await loadDraft(remembered.id);
          if (value.gardenId === metadata.id && !value.closedAt) restored = value;
        } catch {
          // The picker remains available when the remembered draft cannot be opened.
        }
      }
      if (!isAlive() || id !== draftListGeneration.current) return;
      ws.setDrafts(summaries);
      if (restored) ws.adoptDraft(restored);
      ws.setRestoreDraftId(undefined);
      ws.setLoaded(true);
    } catch (problem) {
      if (!isAlive() || id !== draftListGeneration.current) return;
      const failure = timelineError(problem);
      ws.setDraftListError(storageErrorText(failure, t));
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
    const [work, seedbed] = await Promise.allSettled([
      loadTimelineWork([metadata.id]),
      loadRecordedSeedbed(metadata.id),
    ]);
    if (!isAlive() || id !== refreshGeneration.current) return;
    ws.setRefreshing(false);
    if (seedbed.status === 'fulfilled') ws.setSeedbedEvents(seedbed.value);
    ws.setSeedbedError(seedbed.status === 'rejected');
    ws.setWorkLoaded(true);
    ws.setWorkError(work.status === 'rejected');
    if (work.status === 'rejected') {
      fail(work.reason);
      return;
    }
    ws.setTasks(work.value.tasks);
    ws.setEvents(work.value.events);
    if (!updateInspection || inspectionRequest !== ws.inspectionRequest()) return;
    const selected = ws.inspectionRef.current;
    if (inspectCurrentLayout) await inspect(() => readDate(metadata.id, dayKey(), work.value.events));
    else if (initial || selected.kind === 'empty') showDate(selected.date, work.value.events);
    else if (
      selected.kind === 'recorded' &&
      work.value.events.some((value) => value.id === selected.event.id && !value.deleted)
    ) {
      void inspect(async () => ({ ...selected, event: await loadGardenEvent(metadata.id, selected.event.id) }));
    } else if (selected.kind === 'planned' || selected.kind === 'seedbed') void inspect(() => readTask(selected.task));
    else showDate(selected.date, work.value.events);
  }

  const currentEvent = latestRecorded(events);
  useEffect(() => {
    if (!workLoaded || workError) return;
    let cancelled = false;
    const actual = currentEvent ? loadGardenEvent(metadata.id, currentEvent.id) : Promise.resolve(undefined);
    void actual
      .then((event) => {
        if (cancelled) return;
        const document = event?.document ?? { dimensions: metadata.dimensions, beds: [] };
        const recorded = { ...metadata, ...document, name: metadata.name };
        ws.setActualGarden(recorded);
        ws.setActualRecord(event);
        ws.setActualReadError(false);
        props.onCurrentState?.(recorded);
      })
      .catch((problem) => {
        if (cancelled) return;
        ws.setActualReadError(true);
        if (!phone) fail(problem);
      });
    return () => {
      cancelled = true;
    };
  }, [
    currentEvent?.id,
    currentEvent?.eventVersion,
    metadata,
    props.onCurrentState,
    workLoaded,
    workError,
    actualAttempt,
    phone,
  ]);

  function refreshPhone() {
    ws.setActualAttempt((value) => value + 1);
    void refresh();
  }

  return { refresh, refreshDraftList, refreshPhone };
}
