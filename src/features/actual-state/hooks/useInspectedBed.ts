/*
 * The bed in focus on Actual state: the recorded bed (useRecordedBed) with its plant outcome
 * (usePlantOutcome), and what picking an area does there: while plants are picked, it moves the
 * outcome to that area; otherwise it shows the area's details and notes. Nothing is picked while
 * the calendar reviews a record. InspectedBed draws it.
 */

import type { Bed } from '@/domain/layout/bed';
import { areaNoteTarget } from '@/domain/notes/noteModel';
import { inspectionKey } from '@/features/actual-state/utils/gardenInspection';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { useI18n } from '@/shared/i18n/I18nProvider';

import { useInspectionCommands, useInspectionShown } from './inspectionContext';
import type { PlantOutcome } from './usePlantOutcome';
import { usePlantOutcome } from './usePlantOutcome';
import type { RecordedBed } from './useRecordedBed';
import { useRecordedBed } from './useRecordedBed';

/** The page's bed in one render. */
export type InspectedBedState = {
  readonly recorded: RecordedBed;
  readonly outcome: PlantOutcome;
  /** Picks an area from the canvas; `activate: false` only moves the selection, as the arrow keys do. */
  readonly selectArea: (id: string | null, options?: { activate?: boolean }) => void;
  /** Starts picking plants, on the selected area when it holds some, or stops. */
  readonly togglePlantSelection: () => void;
};

/** Holds the bed in focus of the Actual state page. */
export function useInspectedBed(bed: Bed): InspectedBedState {
  const { t } = useI18n();
  const display = useCatalogueText();
  const scene = useInspectionShown();
  const commands = useInspectionCommands();
  const recorded = useRecordedBed(bed, scene.areaId, scene.transplant);
  const outcome = usePlantOutcome({
    bed,
    layoutKey: inspectionKey(scene.props.inspection),
    enabled: !!scene.recordOutcome,
    onArea: (id) => {
      recorded.select(id ?? null);
      if (id) recorded.camera.move('focus', id);
    },
  });

  function selectArea(id: string | null, { activate = true }: { activate?: boolean } = {}) {
    if (scene.props.calendar.reviewing) return;
    if (outcome.mode) {
      if (!activate) recorded.select(id);
      else if (id && recorded.hasPlants(id)) outcome.changeArea(id);
      return;
    }
    recorded.select(id);
    const area = recorded.plan.areas.find((item) => item.id === id);
    commands.selectNoteArea(area ? areaNoteTarget(bed, area, display.area(area, t)) : undefined);
    if (activate) commands.selectBedArea(id);
  }

  function togglePlantSelection() {
    if (!outcome.mode) recorded.camera.setPanning(false);
    const { selectedId } = recorded;
    outcome.toggle(selectedId && recorded.hasPlants(selectedId) ? selectedId : undefined);
  }

  return { recorded, outcome, selectArea, togglePlantSelection };
}
