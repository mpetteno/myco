import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import type { Bed } from '@/domain/layout/bed';
import { areaNoteTarget } from '@/domain/notes/noteModel';
import { useInspectionCommands, useInspectionShown } from '@/features/actual-state/hooks/inspectionContext';
import type { InspectedBedState } from '@/features/actual-state/hooks/useInspectedBed';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { GardenRecap } from '@/features/layout-editor/garden/components/GardenRecap';
import { useI18n } from '@/shared/i18n/I18nProvider';

import { RecordedAreaDetails } from './RecordedAreaDetails';
import { RecordedBedPanel } from './RecordedBedPanel';

type Props = { bed: Bed; document: GardenDocument; state: InspectedBedState };

/** The panel of the bed in focus: its summary, or the picked area's details and its notes. */
export function InspectedBedPanel({ bed, document, state }: Props) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const scene = useInspectionShown();
  const commands = useInspectionCommands();
  const { screen, records } = scene.props;
  const { area, details } = state.recorded;
  const showingArea = scene.bedTool === 'area' && !!area;
  const hide = () => commands.showBedTool({ tool: scene.bedTool, open: false });
  const recap = { ...document, name: bed.name, dimensions: bed, beds: [bed] };
  const openNotes = scene.openNotes;
  return (
    <RecordedBedPanel
      hidden={scene.calendarOpen || state.outcome.mode}
      open={scene.bedControlsOpen}
      showingArea={showingArea}
      onClose={hide}
      onNotes={
        showingArea && openNotes
          ? () => {
              if (screen.phone) hide();
              openNotes(areaNoteTarget(bed, area, display.area(area, t)));
            }
          : undefined
      }
      notesDisabled={screen.busy}
    >
      {showingArea && details ? (
        <>
          <RecordedAreaDetails {...details} />
          {records.plantStatistics?.(bed.id, area.id)}
        </>
      ) : (
        <GardenRecap scope="bed" garden={recap} afterCrops={records.plantStatistics?.(bed.id)} />
      )}
    </RecordedBedPanel>
  );
}
