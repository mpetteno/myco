/*
 * The bed editor page worked out in one place for BedPage to draw: the editing core, the side
 * panel, the shortcuts, when the bed may change, the way back and the details save. Resizing
 * stops while rendering once the editor is hidden, covered or left, and the garden asks whether
 * the plan is unsaved through the frame's handle. See docs/areas.md, "Editor".
 */

import { useImperativeHandle } from 'react';

import type { BedDetails } from '@/domain/layout/bed';
import type { BedEditor } from '@/features/layout-editor/bed/hooks/useBedEditor';
import { useBedEditor } from '@/features/layout-editor/bed/hooks/useBedEditor';
import type { BedPageTools } from '@/features/layout-editor/bed/hooks/useBedPageTools';
import { useBedPageTools } from '@/features/layout-editor/bed/hooks/useBedPageTools';
import type { BedShortcuts } from '@/features/layout-editor/bed/hooks/useBedShortcuts';
import { useBedShortcuts } from '@/features/layout-editor/bed/hooks/useBedShortcuts';
import type { BedPageInput } from '@/features/layout-editor/bed/types/bedPage';
import { saveBedDetails } from '@/features/layout-editor/bed/utils/bedDetails';
import { useChanged } from '@/shared/hooks/useChanged';
import { usePhoneLayout } from '@/shared/hooks/usePhoneLayout';
import { useWideLayout } from '@/shared/hooks/useWideLayout';
import type { Translator } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useWorkspaceHelp } from '@/shared/navigation/WorkspaceHelp';
import { useWorkspaceNavigation } from '@/shared/navigation/workspaceNavigationContext';

/** What the bed editor page draws, and what its parts do. */
export type BedPageModel = {
  readonly editor: BedEditor;
  readonly tools: BedPageTools;
  readonly shortcuts: BedShortcuts;
  /** Whether the bed may change: the garden allows it and the editor is not leaving. */
  readonly canEdit: boolean;
  /** The toolbar waits while the editor leaves or a workflow runs. */
  readonly toolDisabled: boolean;
  /** Whether the history panel covers the inspector. */
  readonly recapOpen: boolean;
  /** The way back: to the bed from an area's fields, else out of the editor. */
  readonly back: { readonly label: string | undefined; readonly go: () => void };
  /** Saves the bed's name and size; returns why they were refused, or null. */
  readonly saveDetails: (details: BedDetails) => string | null;
};

/** The bed editor page: see the top of this file. */
export function useBedPage({ bed, garden, session, frame, actions }: BedPageInput): BedPageModel {
  const { gardenId, getCurrent, areaClipboard } = garden;
  const { active = true, workflowBusy = false, historyDraft = false, draftHistory, initialAdvice } = session;
  const { t } = useI18n();
  const navigation = useWorkspaceNavigation();
  const help = useWorkspaceHelp();
  const wide = useWideLayout();
  const phone = usePhoneLayout();
  const recapOpen = !!draftHistory?.open;
  const editor = useBedEditor({
    bed,
    onSavePlan: actions.onSavePlan,
    beforeLeaving: actions.beforeLeaving,
    onBack: actions.onBack,
    initialAreaId: initialAdvice?.areaId,
    gardenBeds: getCurrent().beds,
    suggestionContext: {
      gardenId,
      location: getCurrent().location,
      enabled: !historyDraft,
      initialDate: initialAdvice?.date,
    },
  });
  const tools = useBedPageTools({
    editor,
    wide,
    phone,
    openedForAdvice: !!initialAdvice,
    recapOpen,
    onCloseHistory: draftHistory?.onClose,
  });
  // Leaving holds the bed too; the camera keeps working.
  const canEdit = garden.canEdit && !editor.leaving;
  const destination = navigation?.destination;
  const shortcuts = useBedShortcuts({
    bed,
    editor,
    areaClipboard,
    enabled:
      active &&
      !help?.open &&
      (!navigation || (navigation.destination === 'gardens' && !navigation.suspended)) &&
      !editor.leaving &&
      !editor.confirmLeave,
    canEdit,
    canRemove: !recapOpen,
  });
  const covered = !active || recapOpen || (destination !== undefined && destination !== 'gardens');
  if (useChanged([active, recapOpen, destination]) && covered) editor.setResizing(false);
  useImperativeHandle(frame.handle, () => ({ unsaved: () => editor.dirty }));
  return {
    editor,
    tools,
    shortcuts,
    canEdit,
    toolDisabled: editor.leaving || workflowBusy,
    recapOpen,
    back: {
      label: backLabel(tools.editingArea, session.returnToBedRecap, t),
      go: tools.editingArea ? tools.backToBed : editor.back,
    },
    saveDetails: (details) => saveBedDetails(details, { bed, editor, onSaveDetails: actions.onSaveDetails, t }),
  };
}

// The label of the way back: to the bed from an area's fields, to the bed's recap on a phone
// that came from it, or else the header's own.
function backLabel(editingArea: boolean, returnToBedRecap: boolean | undefined, t: Translator) {
  if (editingArea) return t('editor.backBed');
  return returnToBedRecap ? t('phone.backToBedRecap') : undefined;
}
