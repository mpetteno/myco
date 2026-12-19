import type { ReactNode } from 'react';

import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import { useInspectionCommands, useInspectionShown } from '@/features/actual-state/hooks/inspectionContext';
import { inspectionKey } from '@/features/actual-state/utils/gardenInspection';
import { GardenRecap } from '@/features/layout-editor/garden/components/GardenRecap';
import { useToday } from '@/shared/hooks/useToday';

import { ReadOnlyBed } from './ReadOnlyBed';

type Props = {
  bed: GardenDocument['beds'][number];
  document: GardenDocument;
  sidebarActions: ReactNode;
};

/** The bed in focus as recorded on the day, with its summary and area tools. */
export function InspectedBed({ bed, document, sidebarActions }: Props) {
  const scene = useInspectionShown();
  const commands = useInspectionCommands();
  const { inspection, screen, calendar, records } = scene.props;
  const { bedTool, openNotes } = scene;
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
            if (screen.phone) commands.showBedTool({ tool: bedTool, open: false });
            openNotes(target, mode);
          }),
        notesDisabled: screen.busy,
        sidebarActions,
        onAreaSelection: commands.selectNoteArea,
        tool: bedTool,
        open: scene.bedControlsOpen,
        calendarOpen: scene.calendarOpen,
        reviewing: calendar.reviewing,
        onSelectArea: commands.selectBedArea,
        onHide: () => commands.showBedTool({ tool: bedTool, open: false }),
      }}
    />
  );
}
