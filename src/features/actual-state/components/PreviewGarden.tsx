import { useState } from 'react';

import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import { CanvasNavigation } from '@/features/canvas/components/CanvasNavigation';
import { useCameraControls } from '@/features/canvas/hooks/useCameraControls';
import { ComposterDetailsPanel } from '@/features/composters/components/ComposterDetailsPanel';
import { ComposterFill } from '@/features/composters/components/ComposterFill';
import { GardenCanvas, gardenCanvasId } from '@/features/layout-editor/garden/components/GardenCanvas';
import { EditorSidebar } from '@/shared/ui/EditorSidebar';

const readOnlyMode = { readOnly: true };

export function PreviewGarden({ scene, day, gardenId }: { scene: GardenDocument; day: string; gardenId?: string }) {
  const [selected, setSelected] = useState<string | null>(null);
  const camera = useCameraControls();
  const composter = scene.composters?.find((composter) => composter.id === selected);
  return (
    <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
      <div className="flex min-h-0 min-w-0 flex-1">
        <CanvasNavigation
          scope="garden"
          disabled={false}
          camera={camera}
          focusId={selected ?? undefined}
          composterSelected={!!composter}
        />
        <div className="min-w-0 flex-1">
          <GardenCanvas
            dimensions={scene.dimensions}
            beds={scene.beds}
            composters={scene.composters}
            selection={{ selectedId: selected, onSelect: setSelected }}
            camera={camera}
            mode={readOnlyMode}
          />
        </div>
      </div>
      {composter && (
        <EditorSidebar
          id="preview-composter"
          title={composter.name}
          focusTarget={gardenCanvasId}
          onClose={() => setSelected(null)}
        >
          <ComposterDetailsPanel composter={composter} beds={scene.beds} />
          {gardenId && (
            <ComposterFill key={`${composter.id}:${day}`} gardenId={gardenId} composterId={composter.id} day={day} />
          )}
        </EditorSidebar>
      )}
    </div>
  );
}
