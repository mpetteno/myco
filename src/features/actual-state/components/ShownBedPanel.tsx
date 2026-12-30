import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import type { Bed } from '@/domain/layout/bed';
import { areaNoteTarget } from '@/domain/notes/notes';
import { useActualStateCommands, useActualStateShown } from '@/features/actual-state/hooks/actualStateContext';
import type { ShownBedState } from '@/features/actual-state/hooks/useShownBed';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { GardenSummary } from '@/features/layout-editor/garden/components/GardenSummary';
import { useI18n } from '@/shared/i18n/I18nProvider';

import { AreasInTurns } from './AreasInTurns';
import { RecordedAreaDetails } from './RecordedAreaDetails';
import { RecordedBedPanel } from './RecordedBedPanel';
import { RenameShownBed } from './RenameShownBed';

type Props = { bed: Bed; scene: GardenDocument; state: ShownBedState };

/** The panel of the bed in focus: its summary, or the picked area's details and its notes. */
export function ShownBedPanel({ bed, scene, state }: Props) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const shown = useActualStateShown();
  const commands = useActualStateCommands();
  const { screen, records } = shown.props;
  const { area, details } = state.recorded;
  const showingArea = shown.bedTool === 'area' && !!area;
  const hide = () => commands.showBedTool({ tool: shown.bedTool, open: false });
  const bedAsGarden = { ...scene, name: bed.name, dimensions: bed, beds: [bed] };
  const openNotes = shown.openNotes;
  return (
    <RecordedBedPanel
      hidden={shown.calendarOpen || state.outcome.outcomeModeOn}
      open={shown.bedControlsOpen}
      showingArea={showingArea}
      onClose={hide}
      onNotes={
        showingArea && openNotes
          ? () => {
              if (screen.phoneLayout) hide();
              openNotes(areaNoteTarget(bed, area, display.area(area, t)));
            }
          : undefined
      }
      notesDisabled={screen.busy}
    >
      {showingArea && details ? (
        <>
          <RecordedAreaDetails {...details} />
          {records.renderPlantStatistics?.(bed.id, area.id)}
          {records.renderAreaCare?.(bed.id, area.id)}
        </>
      ) : (
        <>
          <RenameShownBed bed={bed} />
          <GardenSummary
            scope="bed"
            garden={bedAsGarden}
            afterCrops={
              <>
                <AreasInTurns bed={bed} />
                {records.renderPlantStatistics?.(bed.id)}
                {records.renderAreaCare?.(bed.id)}
              </>
            }
          />
        </>
      )}
    </RecordedBedPanel>
  );
}
