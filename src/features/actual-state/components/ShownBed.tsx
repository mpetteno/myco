/*
 * The bed in focus on Actual state, as recorded on the day (useShownBed): the bed drawn
 * read-only with the button that picks plants for an outcome, the outcome's tools and dialogs,
 * and the bed panel (ShownBedPanel). The preview's bed is ReadOnlyBed.
 */

import type { ReactNode } from 'react';

import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import type { Bed } from '@/domain/layout/bed';
import { useActualStateShown } from '@/features/actual-state/hooks/actualStateContext';
import { useShownBed } from '@/features/actual-state/hooks/useShownBed';
import { CanvasControl } from '@/features/canvas/components/CanvasControl';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useScopedId } from '@/shared/ui/FieldScope';
import { StatusText } from '@/shared/ui/StatusText';

import { OutcomeDialogs } from './OutcomeDialogs';
import { OutcomePlantTools } from './OutcomePlantTools';
import { RecordedBedCanvas } from './RecordedBedCanvas';
import { ShownBedPanel } from './ShownBedPanel';

type Props = {
  bed: Bed;
  scene: GardenDocument;
  /** The note buttons beside the camera controls, hidden while plants are picked. */
  sidebarActions: ReactNode;
};

/** The bed in focus as recorded on the day, with its summary, its areas and its outcomes. */
export function ShownBed({ bed, scene, sidebarActions }: Props) {
  const { t } = useI18n();
  const plantToolsId = useScopedId('bed-plant-selection');
  const shown = useActualStateShown();
  const { screen, calendar, records } = shown.props;
  const state = useShownBed(bed);
  const { recorded, outcome } = state;
  const { outcomeModeOn: mode } = outcome;
  const selectPlants = shown.recordOutcome && (
    <CanvasControl
      icon="select-plants"
      label={t('plants.selectPlants')}
      open={mode}
      aria-controls={mode ? plantToolsId : undefined}
      disabled={screen.busy || (!recorded.planted && !mode)}
      onClick={state.togglePlantSelection}
    />
  );
  const actions = (selectPlants || (!mode && sidebarActions)) && (
    <>
      {selectPlants}
      {!mode && sidebarActions}
    </>
  );
  const selection = { selectedId: recorded.selectedId, keyboard: true, onSelect: state.selectArea };
  return (
    <div inert={calendar.reviewing} className="relative flex min-h-0 min-w-0 flex-1 flex-col lg:flex-row">
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <RecordedBedCanvas
          bed={bed}
          plan={recorded.plan}
          selection={selection}
          camera={recorded.camera}
          plantSelection={outcome.plantSelection}
          actions={actions}
        >
          {mode && <OutcomePlantTools id={plantToolsId} outcome={outcome} disabled={screen.busy} />}
        </RecordedBedCanvas>
        {outcome.saved && !mode && (
          <div className="px-3 py-1">
            <StatusText>{t('plants.outcomeSaved')}</StatusText>
          </div>
        )}
      </div>
      <OutcomeDialogs
        bedId={bed.id}
        outcome={outcome}
        onPlantOutcome={shown.recordOutcome}
        onReloadPlants={records.onReloadPlants}
      />
      <ShownBedPanel bed={bed} scene={scene} state={state} />
    </div>
  );
}
