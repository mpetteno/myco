/*
 * The stand-in for draftRepository in the UI tests: drafts live in the fixture's `drafts`. A save
 * made against an older version, or closing a draft whose activities are not all done, is refused
 * as the database refuses it, through the app's own timeline error.
 */

import type * as Real from '@/features/actual-state/api/draftRepository';
import { timelineError } from '@/features/actual-state/api/timelineErrors';
import { errorCodes } from '@/shared/supabase/errorCodes';

import { clone, fixture, logTo, passGate, refusal, standsInFor } from './fixture';

export const listDrafts: typeof Real.listDrafts = async () => {
  await passGate(fixture().draftListLoad, timelineError);
  const drafts = clone(fixture().drafts ?? []);
  if (!fixture().draftLabelsMissing) return drafts;
  return drafts.map((draft) => ({ ...draft, creatorLabel: undefined, creatorLabelMissing: true }));
};

export const loadDraft: typeof Real.loadDraft = async (id) => {
  const draft = fixture().drafts?.find((value) => value.id === id);
  if (!draft) throw timelineError(refusal(errorCodes.notAllowed));
  return clone(draft);
};

export const saveDraft: typeof Real.saveDraft = async (
  gardenId,
  { id, currentVersion: version, title, document },
  request,
) => {
  const data = fixture();
  await passGate(data.draftSave, timelineError);
  logTo('draftWrites', clone({ gardenId, id, version, title, document, request }));
  const previous = data.drafts?.find((value) => value.id === id);
  if (previous && previous.version !== version) throw timelineError(refusal(errorCodes.rowChanged));
  const saved = {
    gardenId,
    id,
    title,
    createdBy: previous ? previous.createdBy : 'owner-a',
    creatorLabel: previous?.creatorLabel,
    createdAt: previous?.createdAt ?? '2026-11-24T12:00:00Z',
    document: clone(document),
    version: (version ?? 0) + 1,
    updatedAt: '2026-11-24',
  };
  data.drafts = [...(data.drafts ?? []).filter((value) => value.id !== id), saved];
  return clone(saved);
};

export const removeDraft: typeof Real.removeDraft = async (current) => {
  const data = fixture();
  data.drafts = (data.drafts ?? []).filter((value) => value.id !== current.id);
};

export const setDraftClosed: typeof Real.setDraftClosed = async (current, closed) => {
  const data = fixture();
  const draft = data.drafts?.find((value) => value.id === current.id);
  if (!draft) throw timelineError(refusal(errorCodes.notAllowed));
  const activities = (data.tasks ?? []).filter((value) => value.sourceDraftId === draft.id);
  if (
    closed &&
    (!activities.some((value) => value.status === 'completed') ||
      activities.some((value) => value.status === 'planned'))
  )
    throw timelineError(refusal(errorCodes.draftHasOpenActivities));
  draft.closedAt = closed ? new Date().toISOString() : undefined;
  return clone(draft);
};

standsInFor<typeof Real>({ listDrafts, loadDraft, saveDraft, removeDraft, setDraftClosed });
