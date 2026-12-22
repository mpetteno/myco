import { useBedPage } from '@/features/layout-editor/bed/hooks/useBedPage';
import type { BedPageInput } from '@/features/layout-editor/bed/types/bedPage';
import { CropColorContext } from '@/features/layout-editor/planting/hooks/CropColorContext';
import { EditorScreen } from '@/shared/ui/EditorScreen';

import { BedEditorHeader } from './BedEditorHeader';
import { BedPageCanvas } from './BedPageCanvas';
import { BedPageNotices } from './BedPageNotices';
import { BedEditorInspector } from './inspector/BedEditorInspector';
import { BedEditorToolbar } from './inspector/BedEditorToolbar';

/** The bed editor: the bed's areas on a canvas, with its inspector, toolbar and header. */
export function BedPage(input: BedPageInput) {
  const { bed, garden, session, frame, actions } = input;
  const { status, locked, areaClipboard } = garden;
  const { workflowBusy = false, historyDraft = false, draftHistory } = session;
  const page = useBedPage(input);
  const { editor, tools, shortcuts, canEdit, recapOpen, back } = page;
  const { draft, preview } = editor;
  const { tool } = tools;
  return (
    <CropColorContext value={editor.cropColors}>
      <EditorScreen
        header={
          <BedEditorHeader
            bed={bed}
            count={preview.points.length}
            renderHeader={frame.renderHeader}
            save={{ status }}
            navigation={{ backLabel: back.label, onBack: back.go, leaving: editor.leaving }}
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
            pressedTool={tools.pressedTool}
            disabled={page.toolDisabled}
            onHistory={draftHistory?.onToggle}
            historyOpen={recapOpen}
            onTool={tools.openTool}
            workflowActions={session.workflowActions}
            onEditArea={tools.editAreaShown ? tools.editArea : undefined}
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
                settingsOpen: tools.settingsOpen,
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
                panel={{ tool, open: tools.open, onClose: tools.closeInspector }}
                advice={{
                  planning: session.planning,
                  view: tools.adviceView,
                  onView: tools.showAdviceView,
                  historyRevision: session.historyRevision,
                  onSelectArea: tools.selectPanelArea,
                }}
                areas={{
                  deletionDisabled: !canEdit,
                  onCopy: draft.selected ? shortcuts.copyArea : undefined,
                  onPaste: areaClipboard.hasCopy ? shortcuts.pasteArea : undefined,
                }}
                settings={{
                  onSaveDetails: page.saveDetails,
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
