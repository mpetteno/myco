/*
 * The drafts of the garden workspace: the list, the draft open in the editor, the recorded
 * layout being corrected, and the dialogs that act on them. A draft and a correction are
 * also kept in refs, because a request that ends later needs them as they are now.
 */

import { useEffect, useRef, useState } from 'react';

import { sameDocument } from '@/domain/activities/gardenTimeline';
import type { GardenDraft, GardenDraftSummary } from '@/domain/activities/gardenTimeline';
import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import type { GardenCorrection } from '@/features/actual-state/utils/gardenInspection';
import type { WorkspaceAction } from '@/features/garden-workspace/types/workspaceModel';
import type {
  WorkspaceCorrection,
  WorkspaceDialogs,
  WorkspaceDraft,
  WorkspaceDraftList,
} from '@/features/garden-workspace/types/workspaceTypes';
import type { HistoryDraftBridge } from '@/features/layout-editor/garden/types/editorBridge';
import { useLatest } from '@/shared/hooks/useLatest';

/** The drafts of the garden, and the one to open again once they load. */
export function useDraftList(restoredDraftId: string | undefined): WorkspaceDraftList {
  const [drafts, setDrafts] = useState<readonly GardenDraftSummary[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [draftListError, setDraftListError] = useState('');
  const [restoreDraftId, setRestoreDraftId] = useState(restoredDraftId);
  const [unopenedDraft, setUnopenedDraft] = useState<'closed' | 'gone'>();
  return {
    drafts,
    setDrafts,
    loaded,
    setLoaded,
    draftListError,
    setDraftListError,
    restoreDraftId,
    setRestoreDraftId,
    unopenedDraft,
    reportUnopenedDraft: (reason) => setUnopenedDraft(reason),
  };
}

/** The draft open in the editor, the bed it opens on, and the editor's bridge to it. */
export function useDraftSelection(): WorkspaceDraft {
  const [draft, setDraft] = useState<GardenDraft>();
  const [bedToOpen, setBedToOpen] = useState<{ id: string }>();
  const [editorRevision, setEditorRevision] = useState(0);
  const draftPickerBed = useRef<string>(undefined);
  const draftRef = useRef<GardenDraft>(undefined);
  const editor = useRef<HistoryDraftBridge>(null);

  function selectedDraft() {
    return draftRef.current;
  }
  function setSelectedDraft(value: GardenDraft | undefined) {
    draftRef.current = value;
  }
  function pickerBed() {
    return draftPickerBed.current;
  }
  function setPickerBed(bedId: string | undefined) {
    draftPickerBed.current = bedId;
  }

  return {
    draft,
    setDraft,
    bedToOpen,
    setBedToOpen,
    editorRevision,
    setEditorRevision,
    editor,
    selectedDraft,
    setSelectedDraft,
    pickerBed,
    setPickerBed,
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
  function restartCorrection() {
    correctionDirty.current = false;
    correctionValid.current = true;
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
    setCorrection,
    correctionRef,
    corrector,
    correctionUnsaved,
    isCorrectionDirty,
    setCorrectionValid,
    restartCorrection,
    clearCorrection,
    correctionSaved,
  };
}

/** The dialogs and sheets of the workspace, and a plan asked for before a draft was chosen. */
export function useWorkspaceDialogs(): WorkspaceDialogs {
  const [action, setAction] = useState<WorkspaceAction>();
  const [chooserOpen, setChooserOpen] = useState(false);
  const [draftActionsOpen, setDraftActionsOpen] = useState(false);
  const [inspectionCalendar, setInspectionCalendar] = useState(false);
  const [requestedPlan, setRequestedPlan] = useState<{ date: string; title?: string }>();
  const [discard, setDiscard] = useState<{ run: () => void }>();
  return {
    action,
    setAction,
    chooserOpen,
    setChooserOpen,
    draftActionsOpen,
    setDraftActionsOpen,
    inspectionCalendar,
    setInspectionCalendar,
    discard,
    setDiscard,
    requestedPlan,
    setRequestedPlan,
  };
}
