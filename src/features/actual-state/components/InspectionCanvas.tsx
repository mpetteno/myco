import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import type { InspectionView } from '@/features/actual-state/hooks/useInspectionPage';
import type { InspectionControls } from '@/features/actual-state/types/inspectionPage';
import { CanvasNavigation } from '@/features/layout-editor/camera/components/CanvasNavigation';
import { GardenCanvas } from '@/features/layout-editor/garden/components/GardenCanvas';

type Props = { view: InspectionView; document: GardenDocument; controls: InspectionControls };

/** The garden as recorded on the day; on today's record its composters can be moved. */
export function InspectionCanvas({ view, document, controls }: Props) {
  const { scene, props, actions } = view;
  const { panels } = scene;
  const busy = props.screen.busy;
  const canMove = scene.saveComposters && !busy && !view.settingsPending && !scene.composterFormOpen;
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
        onPan={() => panels.setPanning(!panels.panning)}
        onCamera={actions.moveCamera}
      />
      <div className="min-w-0 flex-1">
        <GardenCanvas
          key={scene.key}
          dimensions={document.dimensions}
          beds={document.beds}
          composters={document.composters}
          selection={{ selectedId: panels.selected, onSelect: actions.selectGardenObject }}
          camera={{ command: panels.command, panning: panels.panning }}
          handlers={{
            onMoveComposter: canMove ? view.composterActions.move : undefined,
            onEditBed: actions.inspectBed,
            onMoveBed: () => {},
            onResizeBed: () => {},
            onSetup: () => {},
          }}
          mode={{ showDimensions: true, readOnly: true, allowReadOnlyOpen: true, allowReadOnlyComposterMove: true }}
        />
      </div>
    </div>
  );
}
