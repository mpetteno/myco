/*
 * The bed in focus on Actual state, as recorded on the day (useInspectedBed): the bed drawn
 * read-only with the button that picks plants for an outcome, the outcome's tools and dialogs,
 * and the bed panel (InspectedBedPanel). The preview's bed is ReadOnlyBed.
 */

import type { ReactNode } from 'react';

import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import type { Bed } from '@/domain/layout/bed';
import { useInspectionShown } from '@/features/actual-state/hooks/inspectionContext';
import { useInspectedBed } from '@/features/actual-state/hooks/useInspectedBed';
import { CanvasControl } from '@/features/layout-editor/camera/components/CanvasControl';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useScopedId } from '@/shared/ui/FieldScope';

import { InspectedBedPanel } from './InspectedBedPanel';
import { OutcomeDialogs } from './OutcomeDialogs';
import { OutcomePlantTools } from './OutcomePlantTools';
import { RecordedBedCanvas } from './RecordedBedCanvas';

type Props = {
  bed: Bed;
  document: GardenDocument;
  /** The note buttons beside the camera controls, hidden while plants are picked. */
  sidebarActions: ReactNode;
};

/** The bed in focus as recorded on the day, with its summary, its areas and its outcomes. */
export function InspectedBed({ bed, document, sidebarActions }: Props) {
  const { t } = useI18n();
  const plantToolsId = useScopedId('bed-plant-selection');
  const scene = useInspectionShown();
  const { screen, calendar, records } = scene.props;
  const state = useInspectedBed(bed);
  const { recorded, outcome } = state;
  const { mode } = outcome;
  const selectPlants = scene.recordOutcome && (
    <CanvasControl
      icon="select-plants"
      label={t('plants.selectPlants')}
      pressed={mode}
      aria-expanded={mode}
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
          <p role="status" className="px-3 py-1 text-sm">
            {t('plants.outcomeSaved')}
          </p>
        )}
      </div>
      <OutcomeDialogs
        bedId={bed.id}
        outcome={outcome}
        onPlantOutcome={scene.recordOutcome}
        onReloadPlants={records.onReloadPlants}
      />
      <InspectedBedPanel bed={bed} document={document} state={state} />
    </div>
  );
}
