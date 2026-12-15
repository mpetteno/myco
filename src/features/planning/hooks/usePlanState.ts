/*
 * The state of a plan draft besides its rows: how its requests stand, what waits before the
 * plan can go on, and what its cards show. Each hook holds one of the three; nothing here
 * reads the rows.
 */

import { useId, useRef, useState } from 'react';

import { draftActivityBed } from '@/domain/activities/draftActivityPlan';
import { rowActivity } from '@/domain/activities/plannerRows';
import type { PlannerRow } from '@/domain/activities/plannerRows';
import type {
  PlanCards,
  PlanProgress,
  PlanStatus,
  Recording,
  RefreshContext,
  Removal,
} from '@/features/planning/types/planDraftTypes';

import type { ScheduledTransplantEdit } from './plannerContext';

type Opened = { initialRows: readonly PlannerRow[]; initialFocus?: string; manualTitle?: string; manualDate?: string };

/** Whether a request runs, and what the last one left to say. */
export function usePlanStatus(): PlanStatus {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [unplannedTitle, setUnplannedTitle] = useState('');
  const [invalidRows, setInvalidRows] = useState<ReadonlySet<string>>(new Set());
  const [activityStatus, setActivityStatus] = useState('');
  const request = useRef<{ key: string; id: string } | undefined>(undefined);
  const saving = useRef(false);

  function isSaving() {
    return saving.current;
  }
  function setSaving(running: boolean) {
    saving.current = running;
  }
  function requestId(key: string) {
    if (request.current?.key !== key) request.current = { key, id: crypto.randomUUID() };
    return request.current.id;
  }

  return {
    pending,
    setPending,
    error,
    setError,
    saved,
    setSaved,
    activityStatus,
    setActivityStatus,
    unplannedTitle,
    setUnplannedTitle,
    invalidRows,
    setInvalidRows,
    isSaving,
    setSaving,
    requestId,
  };
}

/** Removals waiting for the draft to be saved, a refresh that failed, and the activity being recorded. */
export function usePlanProgress(): PlanProgress {
  const [removedLocalBatches, setRemovedLocalBatches] = useState<ReadonlySet<string>>(new Set());
  const [stagedRemovals, setStagedRemovals] = useState<readonly Removal[]>([]);
  const [refreshContext, setRefreshContext] = useState<RefreshContext>();
  const [recording, setRecording] = useState<Recording>();
  const [reviewRefreshNeeded, setReviewRefreshNeeded] = useState(false);
  return {
    stagedRemovals,
    setStagedRemovals,
    removedLocalBatches,
    setRemovedLocalBatches,
    refreshContext,
    setRefreshContext,
    reviewRefreshNeeded,
    setReviewRefreshNeeded,
    recording,
    setRecording,
  };
}

/** What the cards show. The bed open at first is the one of the activity the plan was opened for, or added. */
export function usePlanCards({ initialRows, initialFocus, manualTitle, manualDate }: Opened): PlanCards {
  const [transplantDays, setTransplantDays] = useState<Record<string, string>>({});
  const [activeSowings, setActiveSowings] = useState<Record<string, string>>({});
  const [scheduledEdits, setScheduledEdits] = useState<Record<string, ScheduledTransplantEdit>>({});
  const [sowingSelections, setSowingSelections] = useState<Record<string, Record<string, string>>>({});
  const [initiallyOpenBed] = useState(() => {
    const target = initiallyOpenRow({ initialRows, initialFocus, manualTitle, manualDate });
    return target ? draftActivityBed(rowActivity(target)) : undefined;
  });
  const removalReviewId = useId();
  return {
    transplantDays,
    setTransplantDays,
    activeSowings,
    setActiveSowings,
    scheduledEdits,
    setScheduledEdits,
    sowingSelections,
    setSowingSelections,
    initiallyOpenBed,
    removalReviewId,
  };
}

// A new manual activity opens the last row; an activity the plan was opened for opens the first.
function initiallyOpenRow({ initialRows, initialFocus, manualTitle, manualDate }: Opened): PlannerRow | undefined {
  if (manualTitle || manualDate) return initialRows.at(-1);
  return initialFocus ? initialRows[0] : undefined;
}
