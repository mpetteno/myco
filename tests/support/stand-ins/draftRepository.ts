/*
 * The stand-in for draftRepository in the UI tests: drafts live in the fixture's `drafts`. A save
 * or a closing made against an older version, or closing a draft whose activities are not all
 * done, is refused as the database refuses it, through the app's own activity error. As in the
 * database, what is known of a draft's creator comes only with the list: a draft loaded or saved
 * alone has none of it.
 * The planner's rows of a draft live in the fixture's `draftActivities`: a save of them is refused,
 * as the database refuses it, for a draft that is gone, closed, changed or recorded, or for a list
 * that changed, and the list keeps the rows as the repository sends them.
 * The turns of the garden are read from the fixture's drafts by the database's rule: for each area,
 * the open draft changed last that holds it, or else the closed one changed last. The fixture's
 * `gardenTurnsReads` counts the reads.
 */

import { storedRow } from '@/domain/activities/draftActivities';
import type { DraftListItem } from '@/domain/activities/drafts';
import type { Succession } from '@/domain/layout/succession';
import { draftSaveTexts, activityTexts } from '@/features/records/api/activityErrors';
import type * as Real from '@/features/records/api/draftRepository';
import { errorCodes } from '@/shared/supabase/errorCodes';

import { wordedBy } from './failures';
import { clone, fixture, logTo, passGate, refusal, standsInFor } from './fixture';
import { isDraftVersionRecorded } from './recordingRepository';

// A failure as the real repository throws it.
const activityFailure = wordedBy(activityTexts);

export const listDrafts: typeof Real.listDrafts = async () => {
  const data = fixture();
  data.draftListReads = (data.draftListReads ?? 0) + 1;
  await passGate(data.draftListLoad, activityFailure);
  const drafts = clone(fixture().drafts ?? []);
  if (!fixture().draftLabelsMissing) return drafts;
  return drafts.map((draft) => ({ ...alone(draft), creatorLabelMissing: true }));
};

// A draft without the creator fields only the list carries.
function alone<T extends DraftListItem>(draft: T): T {
  const copy: Record<string, unknown> = clone(draft);
  for (const key of ['creatorLabel', 'creatorLabelMissing', 'creatorLeft']) delete copy[key];
  return copy as T;
}

export const loadDraft: typeof Real.loadDraft = async (id) => {
  const draft = fixture().drafts?.find((value) => value.id === id);
  if (!draft) throw activityFailure(refusal(errorCodes.notAllowed));
  return alone(draft);
};

export const saveDraft: typeof Real.saveDraft = async (
  gardenId,
  { id, currentVersion: version, title, document },
  request,
) => {
  const data = fixture();
  await passGate(data.draftSave, wordedBy(draftSaveTexts));
  logTo('draftWrites', clone({ gardenId, id, version, title, document, request }));
  const previous = data.drafts?.find((value) => value.id === id);
  if (previous && previous.version !== version) throw activityFailure(refusal(errorCodes.rowChanged));
  const saved = {
    gardenId,
    id,
    title,
    createdBy: previous ? previous.createdBy : 'owner-a',
    creatorLabel: previous?.creatorLabel,
    creatorLeft: previous?.creatorLeft,
    createdAt: previous?.createdAt ?? '2026-11-24T12:00:00Z',
    document: clone(document),
    version: (version ?? 0) + 1,
    updatedAt: '2026-11-24',
  };
  data.drafts = [...(data.drafts ?? []).filter((value) => value.id !== id), saved];
  return alone(saved);
};

export const deleteDraft: typeof Real.deleteDraft = async (current, withPlanned) => {
  const data = fixture();
  if (withPlanned)
    data.activities = data.activities?.filter(
      (activity) => activity.sourceDraftId !== current.id || activity.status !== 'planned',
    );
  data.drafts = (data.drafts ?? []).filter((value) => value.id !== current.id);
};

export const setDraftClosed: typeof Real.setDraftClosed = async (current, closed) => {
  const data = fixture();
  const draft = data.drafts?.find((value) => value.id === current.id);
  if (!draft) throw activityFailure(refusal(errorCodes.notAllowed));
  if (draft.version !== current.version) throw activityFailure(refusal(errorCodes.rowChanged));
  const activities = (data.activities ?? []).filter((value) => value.sourceDraftId === draft.id);
  const recorded =
    activities.some((value) => value.status === 'completed') ||
    (data.records ?? []).some((value) => value.sourceDraftId === draft.id && !value.deleted);
  if (closed && (!recorded || activities.some((value) => value.status === 'planned')))
    throw activityFailure(refusal(errorCodes.draftHasOpenActivities));
  draft.closedAt = closed ? new Date().toISOString() : undefined;
  return alone(draft);
};

export const loadDraftActivities: typeof Real.loadDraftActivities = async (draftId) =>
  clone(fixture().draftActivities?.[draftId] ?? { version: undefined, rows: [] });

export const saveDraftActivities: typeof Real.saveDraftActivities = async (draft, currentVersion, rows) => {
  const data = fixture();
  await passGate(data.planRowsSave, wordedBy(draftSaveTexts));
  const current = data.drafts?.find((value) => value.id === draft.id && value.gardenId === draft.gardenId);
  if (!current) throw activityFailure(refusal(errorCodes.notFound));
  if (current.closedAt) throw activityFailure(refusal(errorCodes.draftClosed));
  if (current.version !== draft.version) throw activityFailure(refusal(errorCodes.rowChanged));
  if (await isDraftVersionRecorded({ garden: { id: draft.gardenId }, draftId: draft.id, version: draft.version }))
    throw activityFailure(refusal(errorCodes.draftVersionRecorded));
  if (data.draftActivities?.[draft.id]?.version !== currentVersion)
    throw activityFailure(refusal(errorCodes.rowChanged));
  // The rows as the repository sends them, kept as JSON is, so a field left undefined is gone.
  const saved = { version: (currentVersion ?? 0) + 1, rows: JSON.parse(JSON.stringify(rows.map(storedRow))) };
  data.draftActivities = { ...data.draftActivities, [draft.id]: saved };
  return clone(saved);
};

export const loadGardenTurns: typeof Real.loadGardenTurns = async (gardenId) => {
  const data = fixture();
  data.gardenTurnsReads = (data.gardenTurnsReads ?? 0) + 1;
  const drafts = (data.drafts ?? [])
    .filter((draft) => draft.gardenId === gardenId)
    .sort(
      (a, b) =>
        Number(!!a.closedAt) - Number(!!b.closedAt) ||
        b.updatedAt.localeCompare(a.updatedAt) ||
        a.id.localeCompare(b.id),
    );
  const turns: Record<string, Succession> = {};
  const seen = new Set<string>();
  for (const draft of drafts) {
    for (const area of draft.document.beds.flatMap((bed) => bed.areaPlan?.areas ?? [])) {
      if (seen.has(area.id)) continue;
      seen.add(area.id);
      if (area.kind === 'rows' && area.succession) turns[area.id] = clone(area.succession);
    }
  }
  return turns;
};

standsInFor<typeof Real>({
  listDrafts,
  loadDraft,
  saveDraft,
  deleteDraft,
  setDraftClosed,
  loadDraftActivities,
  saveDraftActivities,
  loadGardenTurns,
});
