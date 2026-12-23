import type { ReactNode } from 'react';

import type { AreaPlan } from '@/domain/layout/areaPlan';
import type { Bed } from '@/domain/layout/bed';
import { CanvasNavigation } from '@/features/canvas/components/CanvasNavigation';
import type { CameraControls } from '@/features/canvas/hooks/useCameraControls';
import { AreaPlanCanvas } from '@/features/layout-editor/area/components/AreaPlanCanvas';
import type { AreaFocus } from '@/features/layout-editor/area/components/AreaPlanCanvas';
import type { PlantCanvasSelection } from '@/features/layout-editor/planting/utils/plantSelection';

type Props = {
  bed: Bed;
  plan: AreaPlan;
  selection: {
    readonly selectedId: string | null;
    /** Arrow keys move between areas, as in the workspace inspector. */
    readonly keyboard: boolean;
    readonly onSelect: (id: string | null, options?: { openDetails?: boolean }) => void;
  };
  camera: CameraControls;
  plantSelection?: PlantCanvasSelection;
  /** Controls below the camera buttons; nothing is drawn for them when absent. */
  actions?: ReactNode;
  /** A side panel shown right of the canvas, or under it on a phone held upright. */
  children?: ReactNode;
};

const readOnlyMode = { readOnly: true };

export function RecordedBedCanvas({ bed, plan, selection, camera, plantSelection, actions, children }: Props) {
  const { selectedId } = selection;
  // A double tap on an area brings it into focus; the drawing changes nothing.
  const handlers = { onOpenArea: (area: AreaFocus) => camera.handle.focus(area.id) };
  return (
    <div className="flex min-h-0 flex-1 max-sm:portrait:flex-col">
      <div className="flex min-h-0 min-w-0 flex-1">
        <CanvasNavigation
          scope="bed"
          disabled={false}
          camera={camera}
          focusId={selectedId ?? undefined}
          actions={actions}
        />
        <div className="min-w-0 flex-1">
          <AreaPlanCanvas
            bed={bed}
            plan={plan}
            selection={selection}
            handlers={handlers}
            camera={camera}
            mode={readOnlyMode}
            plantSelection={plantSelection}
          />
        </div>
      </div>
      {children}
    </div>
  );
}
