import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import { useActualStateCommands, useActualStateShown } from '@/features/actual-state/hooks/actualStateContext';
import type { ActualStateControls } from '@/features/actual-state/types/actualStatePage';
import { CanvasNavigation } from '@/features/canvas/components/CanvasNavigation';
import { GardenCanvas } from '@/features/layout-editor/garden/components/GardenCanvas';
import { GardenEditingContext } from '@/features/layout-editor/garden/hooks/GardenEditingContext';
import type { GardenEditing } from '@/features/layout-editor/garden/hooks/GardenEditingContext';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { StatusText } from '@/shared/ui/StatusText';

type Props = { scene: GardenDocument; controls: ActualStateControls };

// The garden canvas of a record: read-only, but a bed opens and today's composters move.
const readOnlyMode: GardenEditing = {
  showDimensions: true,
  readOnly: true,
  allowReadOnlyOpen: true,
  allowReadOnlyComposterMove: true,
};

/** The garden as recorded on the day; on today's record its composters can be moved. */
export function ActualStateCanvas({ scene, controls }: Props) {
  const shown = useActualStateShown();
  const commands = useActualStateCommands();
  const { t } = useI18n();
  const { panels } = shown;
  // Its own panel says it when that is open.
  const composterSaved = panels.composterSaved && !shown.shownComposter;
  const busy = shown.props.screen.busy;
  const canMove = shown.saveComposters && !busy && !shown.settingsPending && !shown.composterFormOpen;
  const camera = { handle: commands.camera, panning: panels.panning, togglePan: commands.togglePan };
  const editing: GardenEditing = {
    ...readOnlyMode,
    onMoveComposter: canMove ? commands.moveComposter : undefined,
    onEditBed: commands.inspectBed,
  };
  return (
    <div className="flex min-h-0 flex-1">
      <CanvasNavigation
        scope="garden"
        disabled={false}
        camera={camera}
        focusId={shown.selectedBed?.id ?? shown.selectedComposter?.id}
        actions={
          (controls.note || controls.composter) && (
            <>
              {controls.note}
              {controls.composter}
            </>
          )
        }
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
        <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center px-4">
          <div
            className={
              composterSaved
                ? 'rounded-lg border border-stone-300 bg-white px-4 py-2 shadow-lg dark:border-stone-700 dark:bg-stone-900'
                : ''
            }
          >
            <StatusText>{composterSaved ? t('composter.composterSaved') : ''}</StatusText>
          </div>
        </div>
      </div>
    </div>
  );
}
