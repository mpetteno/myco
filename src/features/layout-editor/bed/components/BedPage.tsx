import { useBedPage } from '@/features/layout-editor/bed/hooks/useBedPage';
import type { BedPageInput } from '@/features/layout-editor/bed/types/bedPage';
import { CropColorIndexContext } from '@/features/layout-editor/planting/hooks/CropColorIndexContext';
import { EditorScreen } from '@/shared/ui/EditorScreen';

import { BedEditorHeader } from './BedEditorHeader';
import { BedPageCanvas } from './BedPageCanvas';
import { BedPageNotices } from './BedPageNotices';
import { BedEditorInspector } from './inspector/BedEditorInspector';
import { BedEditorToolbar } from './inspector/BedEditorToolbar';

/** The bed editor: the bed's areas on a canvas, with its inspector, toolbar and header. */
export function BedPage(input: BedPageInput) {
  const { bed, garden, host, frame } = input;
  const { workflowBusy = false, draftHistory } = host;
  const page = useBedPage(input);
  const { plan, catalogues, leave, tools, historyOpen, inspectorRef } = page;
  return (
    <CropColorIndexContext value={plan.cropColors}>
      <EditorScreen
        header={
          <BedEditorHeader
            bed={bed}
            plantCount={plan.preview.points.length}
            renderHeader={frame.renderHeader}
            status={garden.status}
            back={page.back}
            leaving={leave.leaving}
            history={page.history}
          />
        }
        toolbar={
          <BedEditorToolbar
            pressedTool={tools.pressedTool}
            disabled={page.toolDisabled}
            onHistory={draftHistory?.onToggle}
            historyOpen={historyOpen}
            onTool={tools.openTool}
            workflowActions={host.workflowActions}
            onEditArea={tools.editAreaShown ? tools.editArea : undefined}
          />
        }
      >
        <div className="relative flex min-h-0 flex-1 flex-col">
          <BedPageNotices
            feedback={frame.feedback}
            message={page.message}
            leave={leave}
            catalogues={catalogues}
            plan={plan}
            reasons={page.reasons}
          />
          <div inert={leave.leaving || workflowBusy} className="relative flex min-h-0 flex-1 flex-col lg:flex-row">
            <BedPageCanvas
              bed={bed}
              plan={plan}
              act={page.act}
              locked={garden.locked}
              leaving={leave.leaving}
              tools={page.canvas}
            />
            {historyOpen &&
              draftHistory?.render(
                { kind: 'bed', bed, plan: plan.areaPlan, areaId: plan.selected?.id },
                tools.selectPanelArea,
              )}
            <div
              ref={inspectorRef}
              hidden={historyOpen}
              inert={historyOpen}
              className={historyOpen ? 'hidden' : 'contents'}
            >
              <BedEditorInspector
                bed={bed}
                plan={plan}
                catalogues={catalogues}
                suggestions={page.suggestions}
                act={page.act}
                panel={page.inspector}
                settings={page.settings}
                areaTools={page.areaTools}
              />
            </div>
          </div>
        </div>
      </EditorScreen>
    </CropColorIndexContext>
  );
}
