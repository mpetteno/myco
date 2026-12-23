import { MAX_AREAS } from '@/domain/layout/areaPlan';
import { CanvasControl } from '@/features/canvas/components/CanvasControl';
import { CanvasNavigation } from '@/features/canvas/components/CanvasNavigation';
import type { CameraControls } from '@/features/canvas/hooks/useCameraControls';
import type { BedPlanView } from '@/features/layout-editor/bed/hooks/useBedEditor';
import type { BedCanvasTools } from '@/features/layout-editor/bed/hooks/useBedPage';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useScopedId } from '@/shared/ui/FieldScope';

type Props = {
  camera: CameraControls;
  /** The plan: its selected area, which Focus centres on and Resize resizes, and whether more fit. */
  plan: BedPlanView;
  tools: BedCanvasTools;
  /** Stops the camera and resizing while the editor leaves. */
  leaving: boolean;
  onAdd: () => void;
  onResize: () => void;
};

/** The bed canvas's camera controls, with adding an area, resizing it, and the bed settings. */
export function BedCanvasToolbar({ camera, plan, tools, leaving, onAdd, onResize }: Props) {
  const { t } = useI18n();
  const settingsId = useScopedId('bed-tool-bed');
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
          <CanvasControl
            icon="add"
            label={t('editor.addArea')}
            disabled={tools.disabled || plan.areaPlan.areas.length >= MAX_AREAS}
            onClick={onAdd}
          />
          <CanvasControl
            icon={resizing ? 'done' : 'resize'}
            label={t(resizing ? 'editor.doneResizing' : 'editor.resizeArea')}
            pressed={resizing}
            disabled={leaving || tools.disabled || !focusId}
            onClick={onResize}
          />
          <CanvasControl
            id={settingsId}
            icon="settings"
            label={t('editor.settings')}
            pressed={tools.settingsOpen}
            aria-expanded={tools.settingsOpen}
            aria-controls={inspectorId}
            disabled={tools.disabled}
            onClick={tools.openSettings}
          />
        </>
      }
    />
  );
}
