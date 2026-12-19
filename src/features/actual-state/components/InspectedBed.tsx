import type { ReactNode } from 'react';

import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import type { InspectionView } from '@/features/actual-state/hooks/useInspectionPage';
import { inspectionKey } from '@/features/actual-state/utils/gardenInspection';
import { GardenRecap } from '@/features/layout-editor/garden/components/GardenRecap';
import { useToday } from '@/shared/hooks/useToday';

import { ReadOnlyBed } from './ReadOnlyBed';

type Props = {
  view: InspectionView;
  bed: GardenDocument['beds'][number];
  document: GardenDocument;
  sidebarActions: ReactNode;
};

/** The bed in focus as recorded on the day, with its summary and area tools. */
export function InspectedBed({ view, bed, document, sidebarActions }: Props) {
  const { scene, props } = view;
  const { inspection, screen, calendar, records } = props;
  const { bedTools, openNotes } = scene;
  const today = useToday();
  return (
    <ReadOnlyBed
      key={inspection.kind === 'recorded' && inspection.date === today ? bed.id : scene.bedKey}
      bed={bed}
      transplant={scene.transplant}
      areaId={scene.areaId}
      layoutKey={inspectionKey(inspection)}
      onPlantOutcome={scene.recordOutcome}
      outcomeDisabled={screen.busy}
      onReloadPlants={records.onReloadPlants}
      inspector={{
        summary: (
          <GardenRecap
            scope="bed"
            garden={{ ...document, name: bed.name, dimensions: bed, beds: [bed] }}
            afterCrops={records.plantStatistics?.(bed.id)}
          />
        ),
        areaStatistics: (area) => records.plantStatistics?.(bed.id, area),
        onAreaNotes:
          openNotes &&
          ((target, mode) => {
            if (screen.phone) bedTools.show({ tool: bedTools.tool, open: false });
            openNotes(target, mode);
          }),
        notesDisabled: screen.busy,
        sidebarActions,
        onAreaSelection: bedTools.selectNoteArea,
        tool: bedTools.tool,
        open: bedTools.controlsOpen,
        calendarOpen: scene.calendarOpen,
        reviewing: calendar.reviewing,
        onSelectArea: view.actions.selectBedArea,
        onHide: () => bedTools.show({ tool: bedTools.tool, open: false }),
      }}
    />
  );
}
