import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import { useInspectionCommands, useInspectionShown } from '@/features/actual-state/hooks/inspectionContext';
import type { InspectionControls } from '@/features/actual-state/types/inspectionPage';
import { CanvasNavigation } from '@/features/layout-editor/camera/components/CanvasNavigation';
import { GardenCanvas } from '@/features/layout-editor/garden/components/GardenCanvas';

type Props = { document: GardenDocument; controls: InspectionControls };

// The garden canvas of a record: read-only, but a bed opens and today's composters move.
const readOnlyMode = {
  showDimensions: true,
  readOnly: true,
  allowReadOnlyOpen: true,
  allowReadOnlyComposterMove: true,
};

/** The garden as recorded on the day; on today's record its composters can be moved. */
export function InspectionCanvas({ document, controls }: Props) {
  const scene = useInspectionShown();
  const commands = useInspectionCommands();
  const { panels } = scene;
  const busy = scene.props.screen.busy;
  const canMove = scene.saveComposters && !busy && !scene.settingsPending && !scene.composterFormOpen;
  const selection = { selectedId: panels.selected, onSelect: commands.selectGardenObject };
  const camera = { command: panels.command, panning: panels.panning };
  const handlers = { onMoveComposter: canMove ? commands.moveComposter : undefined, onEditBed: commands.inspectBed };
  return (
    <div className="flex min-h-0 flex-1">
      <CanvasNavigation
        scope="Garden"
        disabled={false}
        selected={!!scene.selectedBed || !!scene.selectedComposter}
        actions={
          (controls.note || controls.composter) && (
            <>
              {controls.note}
              {controls.composter}
            </>
          )
        }
        composterSelected={!!scene.selectedComposter}
        panning={panels.panning}
        onPan={commands.togglePan}
        onCamera={commands.moveCamera}
      />
      <div className="min-w-0 flex-1">
        <GardenCanvas
          key={scene.key}
          dimensions={document.dimensions}
          beds={document.beds}
          composters={document.composters}
          selection={selection}
          camera={camera}
          handlers={handlers}
          mode={readOnlyMode}
        />
      </div>
    </div>
  );
}
