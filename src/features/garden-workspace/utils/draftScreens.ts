/*
 * The values the drafts screens read, built from the parts of the workspace. See
 * types/draftScreens.ts.
 */

import type { WorkspaceParts } from '@/features/garden-workspace/hooks/useWorkspaceController';
import type {
  CorrectionEditorScreen,
  DraftActionsScreen,
  DraftEditorScreen,
  DraftsScreen,
} from '@/features/garden-workspace/types/draftScreens';
import type { ScreenShown } from '@/features/garden-workspace/types/workspaceScreens';
import type { DraftBedNames } from '@/features/layout-editor/garden/types/bedNames';

/** Drafts: the list, and which editor shows in its place. */
export function draftsScreen(parts: WorkspaceParts, shown: ScreenShown): DraftsScreen {
  return {
    model: parts.model,
    shown,
    data: {
      draft: parts.draft,
      correction: parts.correction,
      drafts: parts.drafts,
      loaded: parts.loaded,
      listError: parts.draftListError,
      closableIds: parts.closableDraftIds,
      pending: parts.busy || !!parts.action,
      unopenedDraft: parts.unopenedDraft,
    },
    commands: {
      retryList: () => void parts.refreshDraftList(),
      setClosed: parts.changeDraftClosed,
      choose: parts.chooseDraft,
      newDraft: () => parts.beginCopy(),
    },
  };
}

/** The open draft's editor. */
export function draftEditorScreen(parts: WorkspaceParts, shown: ScreenShown): DraftEditorScreen {
  return {
    shown,
    data: {
      garden: parts.garden,
      busy: parts.busy,
      editorRevision: parts.editorRevision,
      bedNames: bedNames(parts),
      bedToOpen: parts.bedToOpen,
      phoneBedOrigin: parts.phoneBedEdit?.id,
    },
    commands: {
      settings: parts.settings,
      bridge: parts.draftEditor,
      save: parts.draftSave,
      onSaveError: parts.onSaveError,
      returnToBedRecap: parts.returnToPhoneRecap,
      editorActions: {
        onSaved: parts.draftSaved,
        onReload: parts.reloadEditor,
        onDiscardChanges: parts.props.shell.onDiscardChanges,
        onEditorContextChange: parts.reportEditorContext,
      },
    },
  };
}

/** The correction's editor. */
export function correctionEditorScreen(parts: WorkspaceParts, shown: ScreenShown): CorrectionEditorScreen {
  const cancel = () => parts.leave('correctionClosed');
  return {
    model: parts.model,
    shown,
    data: { garden: parts.garden, busy: parts.busy },
    commands: {
      cancel,
      review: parts.reviewCorrection,
      bridge: parts.correctionEditor,
      hasLocalChanges: () => parts.now().correctionDirty,
      editorActions: {
        onSaved: (current) => parts.send({ type: 'correctionSaved', garden: current }),
        onReload: parts.reloadEditor,
        onDiscardChanges: cancel,
        onEditorContextChange: parts.reportEditorContext,
      },
    },
  };
}

/** A phone's sheet of the open draft's actions. */
export function draftActionsScreen(parts: WorkspaceParts): DraftActionsScreen {
  return {
    data: { busy: parts.busy, closableIds: parts.closableDraftIds },
    commands: {
      close: () => parts.send({ type: 'draftActionsClosed' }),
      duplicate: () => parts.beginCopy(undefined, { duplicate: true }),
      begin: (kind) => parts.openDraftDialog(kind),
      setClosed: parts.changeDraftClosed,
    },
  };
}

// How a draft's beds are renamed: a recorded one on its latest record, once the work and that record
// are read. Until then it says whether they are still being read or their read failed.
function bedNames(parts: WorkspaceParts): DraftBedNames {
  const { actualRecord, currentRecap, currentRecord, workLoaded, workError, actualReadError } = parts;
  if (!workLoaded) return { status: 'loading' };
  if (workError) return { status: 'failed' };
  if (!currentRecord) return { status: 'ready', recorded: undefined };
  if (!actualRecord || !currentRecap) return { status: actualReadError ? 'failed' : 'loading' };
  return {
    status: 'ready',
    recorded: {
      beds: actualRecord.scene.beds,
      save: (rename) => parts.saveBedName(actualRecord, rename),
      onReload: () => void parts.refresh('readDayAgain'),
    },
  };
}
