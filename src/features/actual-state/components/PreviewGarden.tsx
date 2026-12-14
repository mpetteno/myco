import { useState } from 'react';

import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import { ComposterDetails } from '@/features/composters/components/ComposterDetails';
import { ComposterFill } from '@/features/composters/components/ComposterFill';
import { CanvasNavigation } from '@/features/layout-editor/camera/components/CanvasNavigation';
import type { CameraCommand } from '@/features/layout-editor/camera/utils/planCamera';
import { GardenCanvas, gardenCanvasId } from '@/features/layout-editor/garden/components/GardenCanvas';
import { EditorSidebar } from '@/shared/ui/EditorSidebar';

export function PreviewGarden({
  document,
  day,
  gardenId,
}: {
  document: GardenDocument;
  day: string;
  gardenId?: string;
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const [panning, setPanning] = useState(false);
  const [command, setCommand] = useState<CameraCommand>();
  const composter = document.composters?.find((bin) => bin.id === selected);
  return (
    <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
      <div className="flex min-h-0 min-w-0 flex-1">
        <CanvasNavigation
          scope="Garden"
          disabled={false}
          selected={!!selected}
          panning={panning}
          onPan={() => setPanning(!panning)}
          composterSelected={!!composter}
          onCamera={(action) =>
            setCommand((previous) => ({
              action,
              targetId: selected ?? undefined,
              revision: (previous?.revision ?? 0) + 1,
            }))
          }
        />
        <div className="min-w-0 flex-1">
          <GardenCanvas
            dimensions={document.dimensions}
            beds={document.beds}
            composters={document.composters}
            readOnly
            selectedId={selected}
            onSelect={setSelected}
            onEditBed={() => {}}
            onMoveBed={() => {}}
            onResizeBed={() => {}}
            onSetup={() => {}}
            cameraCommand={command}
            panning={panning}
          />
        </div>
      </div>
      {composter && (
        <EditorSidebar
          open
          phoneFull
          id="preview-composter"
          title={composter.name}
          focusTarget={gardenCanvasId}
          onClose={() => setSelected(null)}
        >
          <ComposterDetails bin={composter} beds={document.beds} />
          {gardenId && (
            <ComposterFill key={`${composter.id}:${day}`} gardenId={gardenId} binId={composter.id} day={day} />
          )}
        </EditorSidebar>
      )}
    </div>
  );
}
