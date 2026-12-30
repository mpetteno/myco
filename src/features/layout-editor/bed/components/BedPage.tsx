import { livingPlants } from '@/domain/layout/planPreview';
import { useBedPage } from '@/features/layout-editor/bed/hooks/useBedPage';
import type { BedPageModel } from '@/features/layout-editor/bed/hooks/useBedPage';
import type { BedPageInput } from '@/features/layout-editor/bed/types/bedPage';
import { bedCropMethods } from '@/features/layout-editor/bed/utils/bedCropMethods';
import { chosenPlaces } from '@/features/layout-editor/bed/utils/replanting';
import { CropColorIndexContext } from '@/features/layout-editor/planting/hooks/CropColorIndexContext';
import { CropMethodsContext } from '@/features/layout-editor/planting/hooks/CropMethodsContext';
import type { Translator } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { EditorScreen } from '@/shared/ui/EditorScreen';

import { BedEditorHeader } from './BedEditorHeader';
import { BedPageCanvas } from './BedPageCanvas';
import { BedPageNotices } from './BedPageNotices';
import { BedEditorInspector } from './inspector/BedEditorInspector';
import { BedEditorToolbar } from './inspector/BedEditorToolbar';

// What the toolbar says of the areas chosen together, by what they are chosen for.
const chosenLabels = {
  mulch: 'editor.mulchChosen',
  turns: 'editor.turnsChosen',
  clearPlants: 'editor.clearPlantsApply',
  clearMulch: 'editor.clearMulchApply',
  replant: 'editor.replantApply',
} as const;

/** The bed editor: the bed's areas on a canvas, with its inspector, toolbar and header. */
export function BedPage(input: BedPageInput) {
  const { bed, garden, host, frame } = input;
  const { workflowBusy = false } = host;
  const page = useBedPage(input);
  const { t } = useI18n();
  const { plan, catalogues, leave, tools, inspectorRef } = page;
  return (
    <CropColorIndexContext value={plan.cropColors}>
      <EditorScreen
        header={
          <BedEditorHeader
            bed={bed}
            plantCount={livingPlants(plan.preview.points)}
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
            onTool={tools.openTool}
            workflowActions={host.workflowActions}
            area={areaButton(page, t)}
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
              together={tools.together}
            />
            <div ref={inspectorRef} className="contents">
              <CropMethodsContext value={bedCropMethods(input, page)}>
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
              </CropMethodsContext>
            </div>
          </div>
        </div>
      </EditorScreen>
    </CropColorIndexContext>
  );
}

// The toolbar's way to what is chosen on the drawing while the panel does not show it: the selected
// area's fields, or what is done to the areas chosen together.
function areaButton({ tools, plan }: BedPageModel, t: Translator) {
  const { together, pressedTool, openTool } = tools;
  if (tools.editAreaShown) return { label: t('phone.editArea'), open: tools.editArea };
  const { tool, ids } = together;
  if (!tool || pressedTool === tool) return undefined;
  const count = tool === 'replant' ? chosenPlaces(together.entered.places, plan.emptyPlaces).length : ids.length;
  return { label: t(chosenLabels[tool], { count }), open: () => openTool(tool) };
}
