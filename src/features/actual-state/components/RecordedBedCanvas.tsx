import type { ReactNode } from 'react';

import type { BedAreaPlan } from '@/domain/layout/areaPlan';
import type { Bed } from '@/domain/layout/bed';
import type { BedCamera } from '@/features/actual-state/hooks/useBedCamera';
import { CanvasNavigation } from '@/features/canvas/components/CanvasNavigation';
import { AreaPlanCanvas } from '@/features/layout-editor/area/components/AreaPlanCanvas';
import type { AreaFocus } from '@/features/layout-editor/area/components/AreaPlanCanvas';
import type { PlantCanvasSelection } from '@/features/layout-editor/planting/utils/plantSelection';

type Props = {
  bed: Bed;
  plan: BedAreaPlan;
  selection: {
    readonly selectedId: string | null;
    /** Arrow keys move between areas, as in the workspace inspector. */
    readonly keyboard: boolean;
    readonly onSelect: (id: string | null, options?: { activate?: boolean }) => void;
  };
  camera: BedCamera;
  plantSelection?: PlantCanvasSelection;
  /** Controls below the camera buttons; nothing is drawn for them when absent. */
  actions?: ReactNode;
  /** A side panel shown right of the canvas. */
  children?: ReactNode;
};

const readOnlyMode = { readOnly: true };

export function RecordedBedCanvas({ bed, plan, selection, camera, plantSelection, actions, children }: Props) {
  const { selectedId } = selection;
  // A double tap on an area brings it into focus; the drawing changes nothing.
  const handlers = { onOpenArea: (area: AreaFocus) => camera.move('focus', area.id) };
  return (
    <div className="flex min-h-0 flex-1">
      <CanvasNavigation
        scope="Bed"
        disabled={false}
        selected={!!selectedId}
        panning={camera.panning}
        onPan={() => camera.setPanning(!camera.panning)}
        onCamera={(action) => camera.move(action, selectedId ?? undefined)}
        actions={actions}
      />
      <div className="min-w-0 flex-1">
        <AreaPlanCanvas
          bed={bed}
          plan={plan}
          selection={selection}
          handlers={handlers}
          camera={{ command: camera.command, panning: camera.panning }}
          mode={readOnlyMode}
          plantSelection={plantSelection}
        />
      </div>
      {children}
    </div>
  );
}
