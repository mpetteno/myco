import { useState } from 'react';

import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import { CanvasNavigation } from '@/features/canvas/components/CanvasNavigation';
import { useCanvasCamera } from '@/features/canvas/hooks/useCanvasCamera';
import { ComposterDetails } from '@/features/composters/components/ComposterDetails';
import { ComposterFill } from '@/features/composters/components/ComposterFill';
import { GardenCanvas, gardenCanvasId } from '@/features/layout-editor/garden/components/GardenCanvas';
import { EditorSidebar } from '@/shared/ui/EditorSidebar';

const readOnlyMode = { readOnly: true };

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
  const camera = useCanvasCamera();
  const composter = document.composters?.find((bin) => bin.id === selected);
  return (
    <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
      <div className="flex min-h-0 min-w-0 flex-1">
        <CanvasNavigation
          scope="Garden"
          disabled={false}
          camera={camera}
          focusId={selected ?? undefined}
          composterSelected={!!composter}
        />
        <div className="min-w-0 flex-1">
          <GardenCanvas
            dimensions={document.dimensions}
            beds={document.beds}
            composters={document.composters}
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
          <ComposterDetails bin={composter} beds={document.beds} />
          {gardenId && (
            <ComposterFill key={`${composter.id}:${day}`} gardenId={gardenId} binId={composter.id} day={day} />
          )}
        </EditorSidebar>
      )}
    </div>
  );
}
