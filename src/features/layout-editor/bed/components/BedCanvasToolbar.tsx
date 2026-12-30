import { CanvasControl } from '@/features/canvas/components/CanvasControl';
import { CanvasNavigation } from '@/features/canvas/components/CanvasNavigation';
import type { CameraControls } from '@/features/canvas/hooks/useCameraControls';
import type { BedPlanView } from '@/features/layout-editor/bed/hooks/useBedEditor';
import type { BedCanvasTools } from '@/features/layout-editor/bed/hooks/useBedPage';
import type { ChosenTogether } from '@/features/layout-editor/bed/hooks/useChosenTogether';
import { changedBy } from '@/features/layout-editor/bed/utils/chosenAreas';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useScopedId } from '@/shared/ui/FieldScope';

type Props = {
  camera: CameraControls;
  /** The plan: its selected area, which Focus centres on and Resize resizes, and whether more fit. */
  plan: BedPlanView;
  tools: BedCanvasTools;
  together: ChosenTogether;
  /** Stops the camera and resizing while the editor leaves. */
  leaving: boolean;
  onAdd: () => void;
  onResize: () => void;
};

/** The bed canvas's camera controls, with adding an area, resizing it, mulching several, planting them in turns or clearing them, planting empty places again, and the bed settings. */
export function BedCanvasToolbar({ camera, plan, tools, together, leaving, onAdd, onResize }: Props) {
  const { t } = useI18n();
  const settingsId = useScopedId('bed-tool-bed');
  const mulchId = useScopedId('bed-tool-mulch');
  const turnsId = useScopedId('bed-tool-turns');
  const clearPlantsId = useScopedId('bed-tool-clearPlants');
  const clearMulchId = useScopedId('bed-tool-clearMulch');
  const replantId = useScopedId('bed-tool-replant');
  const { areas } = plan.areaPlan;
  const inspectorId = useScopedId('bed-inspector');
  const focusId = plan.selected?.id;
  const { resizing } = plan;
  return (
    <CanvasNavigation
      scope="bed"
      camera={camera}
      focusId={focusId}
      disabled={leaving}
      actions={
        <>
          <CanvasControl icon="add" label={t('editor.addArea')} disabled={tools.disabled} onClick={onAdd} />
          <CanvasControl
            icon={resizing ? 'done' : 'resize'}
            label={t(resizing ? 'editor.doneResizing' : 'editor.resizeArea')}
            pressed={resizing}
            disabled={leaving || tools.disabled || !focusId}
            onClick={onResize}
          />
          <CanvasControl
            id={mulchId}
            icon="mulch"
            label={t('editor.mulchAreas')}
            pressed={together.tool === 'mulch'}
            disabled={leaving || tools.disabled || !areas.length}
            onClick={() => together.toggle('mulch')}
          />
          {plan.inTurns && (
            <CanvasControl
              id={turnsId}
              icon="turns"
              label={t('editor.turnsAreas')}
              pressed={together.tool === 'turns'}
              disabled={leaving || tools.disabled || !plan.rows.length}
              onClick={() => together.toggle('turns')}
            />
          )}
          {plan.inTurns && (
            <CanvasControl
              id={clearPlantsId}
              icon="clear-plants"
              label={t('editor.clearPlantsAreas')}
              pressed={together.tool === 'clearPlants'}
              disabled={leaving || tools.disabled || !areas.some((area) => changedBy('clearPlants', area))}
              onClick={() => together.toggle('clearPlants')}
            />
          )}
          {plan.inTurns && (
            <CanvasControl
              id={clearMulchId}
              icon="clear-mulch"
              label={t('editor.clearMulchAreas')}
              pressed={together.tool === 'clearMulch'}
              disabled={leaving || tools.disabled || !areas.some((area) => changedBy('clearMulch', area))}
              onClick={() => together.toggle('clearMulch')}
            />
          )}
          {plan.inTurns && (
            <CanvasControl
              id={replantId}
              icon="replant"
              label={t('editor.replantPlaces')}
              pressed={together.tool === 'replant'}
              disabled={leaving || tools.disabled || !plan.emptyPlaces.length}
              onClick={() => together.toggle('replant')}
            />
          )}
          <CanvasControl
            id={settingsId}
            icon="settings"
            label={t('editor.settings')}
            open={tools.settingsOpen}
            aria-controls={inspectorId}
            disabled={tools.disabled}
            onClick={tools.openSettings}
          />
        </>
      }
    />
  );
}
