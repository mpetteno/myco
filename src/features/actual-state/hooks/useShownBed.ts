/*
 * The bed in focus on Actual state: the recorded bed (useRecordedBed) with its plant outcome
 * (usePlantOutcome), and what picking an area does there: while plants are picked, the shortcuts
 * work on that area and the plants already picked stay; otherwise it shows the area's details and notes. Nothing is picked while
 * the calendar reviews a record. ShownBed draws it.
 */

import type { Bed } from '@/domain/layout/bed';
import { areaNoteTarget } from '@/domain/notes/notes';
import { shownStateKey } from '@/features/actual-state/utils/shownState';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { useI18n } from '@/shared/i18n/I18nProvider';

import { useActualStateCommands, useActualStateShown } from './actualStateContext';
import type { PlantOutcomeRecording } from './usePlantOutcome';
import { usePlantOutcome } from './usePlantOutcome';
import type { RecordedBed } from './useRecordedBed';
import { useRecordedBed } from './useRecordedBed';

/** The page's bed in one render. */
export type ShownBedState = {
  readonly recorded: RecordedBed;
  readonly outcome: PlantOutcomeRecording;
  /** Picks an area from the canvas; `openDetails: false` only moves the selection, as the arrow keys do. */
  readonly selectArea: (id: string | null, options?: { openDetails?: boolean }) => void;
  /** Starts picking plants, on the selected area when it holds some, or stops. */
  readonly togglePlantSelection: () => void;
};

/** Holds the bed in focus of the Actual state page. */
export function useShownBed(bed: Bed): ShownBedState {
  const { t } = useI18n();
  const display = useCatalogueText();
  const shown = useActualStateShown();
  const commands = useActualStateCommands();
  const recorded = useRecordedBed(bed, shown.areaId, shown.transplant);
  const outcome = usePlantOutcome({
    bed,
    layoutKey: shownStateKey(shown.props.shownState),
    enabled: !!shown.recordOutcome,
    onArea: (id, { focus }) => {
      recorded.select(id ?? null);
      if (!focus) return;
      if (id) recorded.camera.handle.focus(id);
      else recorded.camera.handle.fit();
    },
  });

  function selectArea(id: string | null, { openDetails = true }: { openDetails?: boolean } = {}) {
    if (shown.props.calendar.reviewing) return;
    if (outcome.outcomeModeOn) {
      // The arrow keys only step through the areas: the drawing stays where it is.
      if (id && recorded.hasPlants(id)) outcome.changeArea(id, { focus: openDetails });
      else if (!openDetails) recorded.select(id);
      return;
    }
    recorded.select(id);
    const area = recorded.plan.areas.find((item) => item.id === id);
    commands.selectNoteArea(area ? areaNoteTarget(bed, area, display.area(area, t)) : undefined);
    if (openDetails) commands.selectBedArea(id);
  }

  function togglePlantSelection() {
    if (!outcome.outcomeModeOn) recorded.stopPanning();
    const { selectedId } = recorded;
    outcome.toggle(selectedId && recorded.hasPlants(selectedId) ? selectedId : undefined);
  }

  return { recorded, outcome, selectArea, togglePlantSelection };
}
