/*
 * Choosing, closing and starting drafts in the garden workspace, and opening the dialogs
 * that act on the open draft. A draft chosen for a phone bed must hold that bed, and a
 * plan asked for before a draft was chosen opens once one is.
 */

import { documentOf, latestRecorded, withListedCreator } from '@/domain/activities/gardenTimeline';
import type { GardenDraft, GardenDraftSummary } from '@/domain/activities/gardenTimeline';
import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import type { TimelineAction } from '@/features/actual-state/types/timelineAction';
import { inspectionDocument } from '@/features/actual-state/utils/gardenInspection';
import type { GardenInspection } from '@/features/actual-state/utils/gardenInspection';
import type { WorkspaceAction } from '@/features/garden-workspace/types/workspaceModel';
import type { Workspace } from '@/features/garden-workspace/types/workspaceTypes';
import { loadDraft, setDraftClosed } from '@/features/records/api/draftRepository';
import { loadRecord } from '@/features/records/api/recordRepository';
import { dataError } from '@/shared/errors/dataError';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { dayKey } from '@/shared/units/days';

import type { WorkspaceRefresh } from './useWorkspaceRefresh';

/** Where a dialog on the open draft starts: its day (today by default), bed, title and focus. */
export type DraftStart = {
  readonly date?: string;
  readonly bedId?: string;
  readonly title?: string;
  readonly surface?: WorkspaceAction['surface'];
  readonly manualDate?: string;
  readonly activityFocus?: string;
};

export type DraftChoice = {
  /** Opens the plan asked for before a draft was chosen, in `value`. */
  reviewRequestedPlan: (value: GardenDraft) => void;
  chooseDraft: (id: string) => void;
  changeDraftClosed: (target: GardenDraftSummary, closed: boolean) => void;
  /**
   * Starts a new draft from an inspection, the open draft (`duplicate`) or the garden as recorded.
   * `onStart` runs once the copy has started: after any question and the save of the open draft.
   */
  beginCopy: (selection?: GardenInspection, options?: { duplicate?: boolean; onStart?: () => void }) => void;
  /** Opens a dialog on the open draft, once it is saved. */
  beginDraft: (kind: TimelineAction, start?: DraftStart) => void;
};

/** Chooses and starts drafts. */
export function useDraftChoice(ws: Workspace, { refresh }: WorkspaceRefresh): DraftChoice {
  // The React Compiler cannot compile this: it refers to a function above its declaration.
  'use no memo';
  const { t } = useI18n();
  const { metadata, drafts, editor, phoneBedEdit, requestedPlan, guarded, pickerBed, setPickerBed } = ws;
  const { setAction, setChooserOpen, setBedDraftError, setBedToOpen, setDrafts, setRequestedPlan } = ws;

  function reviewRequestedPlan(value: GardenDraft) {
    if (!requestedPlan) return;
    setAction({
      kind: 'plan',
      garden: { ...metadata, ...value.document, version: value.version },
      title: requestedPlan.title ?? value.title,
      manualTitle: requestedPlan.title,
      manualDate: requestedPlan.date,
      date: requestedPlan.date,
    });
    setRequestedPlan(undefined);
  }

  function chooseDraft(id: string) {
    if (!id) return;
    if (drafts.some((value) => value.id === id && value.closedAt)) return;
    const selected = ws.selectedDraft();
    if (id === selected?.id) {
      const bedId = pickerBed();
      if (bedId) {
        const document = editor.current?.getCurrent() ?? selected.document;
        if (document.beds.some((bed) => bed.id === bedId)) {
          setBedDraftError(undefined);
          setBedToOpen({ id: bedId });
        } else if (phoneBedEdit?.id === bedId) {
          setBedDraftError(t('phone.draftMissingBed', { name: phoneBedEdit.name }));
          return;
        }
        setPickerBed(undefined);
      }
      setChooserOpen(false);
      if (requestedPlan) {
        beginDraft('plan', { date: requestedPlan.date, title: requestedPlan.title, manualDate: requestedPlan.date });
        setRequestedPlan(undefined);
      }
      return;
    }
    guarded(async () => {
      const value = await loadDraft(id);
      if (value.closedAt) {
        setDrafts((previous) => previous.map((item) => (item.id === value.id ? withListedCreator(value, item) : item)));
        throw dataError('workspace.draftReopenRequired');
      }
      if (
        phoneBedEdit &&
        pickerBed() === phoneBedEdit.id &&
        !value.document.beds.some((bed) => bed.id === phoneBedEdit.id)
      ) {
        setBedDraftError(t('phone.draftMissingBed', { name: phoneBedEdit.name }));
        return;
      }
      setBedDraftError(undefined);
      ws.adoptDraft(value, pickerBed());
      setPickerBed(undefined);
      setChooserOpen(false);
      reviewRequestedPlan(value);
    });
  }

  function changeDraftClosed(target: GardenDraftSummary, closed: boolean) {
    guarded(async () => {
      const selected = ws.selectedDraft();
      const current = closed && selected?.id === target.id ? selected : target;
      const updated = await setDraftClosed(current, closed);
      if (closed && ws.selectedDraft()?.id === updated.id) {
        ws.setSelectedDraft(undefined);
        ws.setDraft(undefined);
        setBedToOpen(undefined);
      }
      setDrafts((previous) =>
        previous.map((item) => (item.id === updated.id ? withListedCreator(updated, item) : item)),
      );
      void refresh({ updateInspection: false });
    });
  }

  async function initialDocument(): Promise<GardenDocument> {
    const current = latestRecorded(ws.events);
    return current
      ? (await loadRecord(metadata.id, current.id)).document
      : { name: metadata.name, dimensions: metadata.dimensions, beds: [] };
  }

  function beginCopy(
    selection?: GardenInspection,
    { duplicate = false, onStart }: { duplicate?: boolean; onStart?: () => void } = {},
  ) {
    guarded(async () => {
      const document = selection || duplicate ? shownDocument(selection) : await initialDocument();
      if (!document) throw dataError('workspace.noState');
      if (phoneBedEdit && pickerBed() === phoneBedEdit.id && !document.beds.some((bed) => bed.id === phoneBedEdit.id)) {
        setBedDraftError(t('phone.recordedMissingBed', { name: phoneBedEdit.name }));
        return;
      }
      setBedDraftError(undefined);
      onStart?.();
      ws.setPage('drafts');
      if (!duplicate) setChooserOpen(true);
      setAction({
        kind: 'copy',
        surface: duplicate ? undefined : 'picker',
        garden: { ...metadata, ...documentOf(document) },
        title: duplicate ? (ws.selectedDraft()?.title ?? metadata.name) : metadata.name,
        date: selection?.date ?? dayKey(),
      });
    });
  }

  // The inspected layout, or else the open draft.
  function shownDocument(selection: GardenInspection | undefined) {
    return selection ? inspectionDocument(selection) : editor.current?.getCurrent();
  }

  function beginDraft(
    kind: TimelineAction,
    { date = dayKey(), bedId, title, surface, manualDate, activityFocus }: DraftStart = {},
  ) {
    guarded(async () => {
      const current = editor.current?.getCurrent();
      const selected = ws.selectedDraft();
      if (!current || !selected) return;
      setAction({
        kind,
        garden: { ...current, location: metadata.location },
        title: title ?? selected.title,
        date,
        bedId,
        surface,
        manualTitle: title,
        manualDate,
        activityFocus,
      });
    });
  }

  return { reviewRequestedPlan, chooseDraft, changeDraftClosed, beginCopy, beginDraft };
}
