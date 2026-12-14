import type { ReactNode } from 'react';

import type { BedAreaPlan } from '@/domain/layout/areaPlan';
import type { Bed } from '@/domain/layout/bed';
import type { BedCamera } from '@/features/actual-state/hooks/useBedCamera';
import { AreaPlanCanvas } from '@/features/layout-editor/area/components/AreaPlanCanvas';
import { CanvasNavigation } from '@/features/layout-editor/camera/components/CanvasNavigation';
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
  actions: ReactNode;
  /** A side panel shown right of the canvas. */
  children: ReactNode;
};

export function RecordedBedCanvas({ bed, plan, selection, camera, plantSelection, actions, children }: Props) {
  const { selectedId } = selection;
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
          readOnly
          keyboardSelection={selection.keyboard}
          selectedId={selectedId}
          onSelect={selection.onSelect}
          onBounds={() => {}}
          onOpenArea={(area) => camera.move('focus', area.id)}
          cameraCommand={camera.command}
          panning={camera.panning}
          plantSelection={plantSelection}
        />
      </div>
      {children}
    </div>
  );
}
