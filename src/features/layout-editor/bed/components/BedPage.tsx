import type { Bed } from '@/domain/layout/bed';
import { useBedEditor } from '@/features/layout-editor/bed/hooks/useBedEditor';
import { useBedPageTools } from '@/features/layout-editor/bed/hooks/useBedPageTools';
import { useBedShortcuts } from '@/features/layout-editor/bed/hooks/useBedShortcuts';
import { useBedWorkspaceSync } from '@/features/layout-editor/bed/hooks/useBedWorkspaceSync';
import type {
  BedPageActions,
  BedPageFrame,
  BedPageGarden,
  BedPageSession,
} from '@/features/layout-editor/bed/types/bedPage';
import { saveBedDetails } from '@/features/layout-editor/bed/utils/bedDetails';
import { CropColorContext } from '@/features/layout-editor/planting/hooks/CropColorContext';
import { usePhoneLayout } from '@/shared/hooks/usePhoneLayout';
import { useWideLayout } from '@/shared/hooks/useWideLayout';
import type { Translator } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useWorkspaceHelp } from '@/shared/navigation/WorkspaceHelp';
import { useWorkspaceNavigation } from '@/shared/navigation/workspaceNavigationContext';
import { EditorScreen } from '@/shared/ui/EditorScreen';

import { BedEditorHeader } from './BedEditorHeader';
import { BedPageCanvas } from './BedPageCanvas';
import { BedPageNotices } from './BedPageNotices';
import { BedEditorInspector } from './inspector/BedEditorInspector';
import { BedEditorToolbar } from './inspector/BedEditorToolbar';

type BedPageProps = {
  bed: Bed;
  garden: BedPageGarden;
  session: BedPageSession;
  frame: BedPageFrame;
  actions: BedPageActions;
};

/** The bed editor: the bed's areas on a canvas, with its inspector, toolbar and header. */
export function BedPage({ bed, garden, session, frame, actions }: BedPageProps) {
  const { gardenId, userId, getCurrent, status, areaClipboard } = garden;
  const { active = true, workflowBusy = false, historyDraft = false, draftHistory, initialAdvice } = session;
  const { t } = useI18n();
  const navigation = useWorkspaceNavigation();
  const help = useWorkspaceHelp();
  const wide = useWideLayout();
  const phone = usePhoneLayout();
  const recapOpen = !!draftHistory?.open;
  const editor = useBedEditor({
    bed,
    userId,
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
      revision: session.historyRevision ?? '',
    },
  });
  const { draft, preview } = editor;
  const tools = useBedPageTools({
    editor,
    wide,
    phone,
    openedForAdvice: !!initialAdvice,
    recapOpen,
    onCloseHistory: draftHistory?.onClose,
  });
  const { tool, inspectorOpen, editingArea } = tools;
  const toolDisabled = editor.leaving || workflowBusy;
  // A garden changed elsewhere locks every edit until Reload; the camera keeps working.
  const locked = !!status.conflict;
  const canEdit = !toolDisabled && !locked;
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
  useBedWorkspaceSync({ editor, active, recapOpen, destination: navigation?.destination, frame });
  return (
    <CropColorContext value={editor.cropColors}>
      <EditorScreen
        header={
          <BedEditorHeader
            bed={bed}
            count={preview.points.length}
            frame={{
              renderHeader: frame.renderHeader,
              gardenName: getCurrent().name,
              user: frame.user,
              onOpenCalendar: frame.onOpenCalendar,
            }}
            save={{ dirty: editor.dirty, status, historyDraft }}
            navigation={{
              backLabel: backLabel(editingArea, session.returnToBedRecap, t),
              onBack: editingArea ? tools.backToBed : editor.back,
              leaving: editor.leaving,
            }}
            history={{
              canUndo: editor.canUndo && canEdit,
              onUndo: editor.undo,
              canRedo: editor.canRedo && canEdit,
              onRedo: editor.redo,
            }}
          />
        }
        toolbar={
          <BedEditorToolbar
            tool={tool}
            controlsOpen={inspectorOpen}
            disabled={toolDisabled}
            onHistory={draftHistory?.onToggle}
            historyOpen={recapOpen}
            onTool={tools.openTool}
            workflowActions={session.workflowActions}
            onEditArea={
              draft.selected && ((phone && !editingArea) || tools.adviceOpen || recapOpen) ? tools.editArea : undefined
            }
          />
        }
      >
        <div className="relative flex min-h-0 flex-1 flex-col">
          <BedPageNotices editor={editor} feedback={frame.feedback} shortcuts={shortcuts} />
          <div inert={editor.leaving || workflowBusy} className="relative flex min-h-0 flex-1 flex-col lg:flex-row">
            <BedPageCanvas
              bed={bed}
              editor={editor}
              locked={locked}
              tools={{
                disabled: !canEdit,
                settingsOpen: inspectorOpen && !recapOpen && tool === 'bed',
                onSettings: () => tools.openTool('bed'),
                onAddArea: tools.addArea,
                onCloseHistory: draftHistory?.onClose,
              }}
              onSelectArea={tools.selectArea}
            />
            {recapOpen &&
              draftHistory?.render(
                { kind: 'bed', bed, plan: draft.plan, areaId: draft.selected?.id },
                tools.selectPanelArea,
              )}
            <div hidden={recapOpen} inert={recapOpen} className={recapOpen ? 'hidden' : 'contents'}>
              <BedEditorInspector
                bed={bed}
                editor={editor}
                locked={locked}
                panel={{ tool, open: tools.controlsOpen, onClose: tools.closeInspector }}
                advice={{
                  planning: session.planning,
                  view: tools.adviceView,
                  onView: tools.setAdviceView,
                  historyRevision: session.historyRevision,
                  onSelectArea: tools.selectPanelArea,
                }}
                areas={{
                  deletionDisabled: !canEdit,
                  onCopy: draft.selected ? shortcuts.copyArea : undefined,
                  onPaste: areaClipboard.hasCopy() ? shortcuts.pasteArea : undefined,
                }}
                settings={{
                  onSaveDetails: (details) =>
                    saveBedDetails(details, { bed, editor, onSaveDetails: actions.onSaveDetails, t }),
                  onPosition: actions.onPosition,
                  onDelete: actions.onDelete,
                  onCopy: actions.onCopy,
                  copyMessage: actions.copyMessage,
                  historyDraft,
                }}
              />
            </div>
          </div>
        </div>
      </EditorScreen>
    </CropColorContext>
  );
}

// The label of the way back: to the bed from an area's fields, to the bed's recap on a phone
// that came from it, or else the header's own.
function backLabel(editingArea: boolean, returnToBedRecap: boolean | undefined, t: Translator) {
  if (editingArea) return t('editor.backBed');
  return returnToBedRecap ? t('phone.backToBedRecap') : undefined;
}
