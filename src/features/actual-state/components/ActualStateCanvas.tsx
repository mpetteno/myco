import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import { useActualStateCommands, useActualStateShown } from '@/features/actual-state/hooks/actualStateContext';
import type { ActualStateControls } from '@/features/actual-state/types/actualStatePage';
import { CanvasNavigation } from '@/features/canvas/components/CanvasNavigation';
import { GardenCanvas } from '@/features/layout-editor/garden/components/GardenCanvas';
import { GardenEditingContext } from '@/features/layout-editor/garden/hooks/GardenEditingContext';
import type { GardenEditing } from '@/features/layout-editor/garden/hooks/GardenEditingContext';

type Props = { scene: GardenDocument; controls: ActualStateControls };

// The garden canvas of a record: read-only, but a bed opens.
const readOnlyMode: GardenEditing = {
  showDimensions: true,
  readOnly: true,
  allowReadOnlyOpen: true,
};

/** The garden as recorded on the day. */
export function ActualStateCanvas({ scene, controls }: Props) {
  const shown = useActualStateShown();
  const commands = useActualStateCommands();
  const { panels } = shown;
  const camera = { handle: commands.camera, panning: panels.panning, togglePan: commands.togglePan };
  const editing: GardenEditing = { ...readOnlyMode, onEditBed: commands.inspectBed };
  return (
    <div className="flex min-h-0 flex-1">
      <CanvasNavigation
        scope="garden"
        disabled={false}
        camera={camera}
        focusId={shown.selectedBed?.id ?? shown.selectedComposter?.id}
        actions={controls.note}
        composterSelected={!!shown.selectedComposter}
      />
      <div className="relative min-w-0 flex-1">
        <GardenEditingContext value={editing}>
          <GardenCanvas
            key={shown.key}
            dimensions={scene.dimensions}
            beds={scene.beds}
            composters={scene.composters}
            selectedId={panels.selected}
            onSelect={commands.selectGardenObject}
            camera={camera}
          />
        </GardenEditingContext>
      </div>
    </div>
  );
}
