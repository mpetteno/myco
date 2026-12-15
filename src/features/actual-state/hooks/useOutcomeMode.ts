/*
 * Recording a plant outcome on a recorded bed: the selection mode, the picked plants, the chosen
 * action and its form fields. Leaving the mode clears all of them; a new layout drops the action.
 * See docs/activities.md, "Record pickings, harvests and plant losses".
 */

import { useState } from 'react';

import type { Bed } from '@/domain/layout/bed';
import { dayKey } from '@/domain/records/gardenHistory';
import type { PlantOutcomeKind } from '@/domain/records/plantOutcomes';
import type { OutcomeFields } from '@/features/actual-state/components/PlantOutcomeForm';
import { useChanged } from '@/shared/hooks/useChanged';

import type { PlantPicking } from './usePlantPicking';
import { usePlantPicking } from './usePlantPicking';

/** Where the outcome mode reads the bed from, and how it tells the bed which area it picked. */
export type OutcomeModeOptions = {
  readonly bed: Bed;
  readonly layoutKey: string | undefined;
  /** False when the bed cannot record outcomes: the mode then never turns on. */
  readonly enabled: boolean;
  /** Called with the picked area, or undefined when the area is cleared. */
  readonly onArea: (id: string | undefined) => void;
};

/** The outcome mode's state and the actions that change it. */
export type OutcomeMode = {
  readonly mode: boolean;
  readonly picking: PlantPicking;
  readonly kind: PlantOutcomeKind | undefined;
  readonly setKind: (kind: PlantOutcomeKind | undefined) => void;
  readonly fields: OutcomeFields;
  readonly setFields: (fields: OutcomeFields) => void;
  readonly savedOutcome: boolean;
  readonly plantSelection:
    | { areaId: string | undefined; positions: ReadonlySet<string>; onToggle: (id: string) => void }
    | undefined;
  readonly changeArea: (id?: string) => void;
  readonly toggle: (initialArea: string | undefined) => void;
  readonly finish: () => void;
};

/** Holds one bed's outcome mode. */
export function useOutcomeMode({ bed, layoutKey, enabled, onArea }: OutcomeModeOptions): OutcomeMode {
  const picking = usePlantPicking(bed, layoutKey);
  const [selectingPlants, setSelectingPlants] = useState(false);
  const [kind, setKind] = useState<PlantOutcomeKind>();
  const [fields, setFields] = useState<OutcomeFields>(freshFields);
  const [savedOutcome, setSavedOutcome] = useState(false);
  const mode = selectingPlants && enabled;
  const { setPositions } = picking;

  if (useChanged([layoutKey])) setKind(undefined);

  function changeArea(id?: string) {
    picking.setPlantArea(id);
    setPositions([]);
    picking.setSelectedCropKey('');
    onArea(id);
  }

  function cancel() {
    setSelectingPlants(false);
    picking.setPlantArea(undefined);
    setPositions([]);
    picking.setPositionList(false);
    setKind(undefined);
    setFields(freshFields());
  }

  function toggle(initialArea: string | undefined) {
    if (mode) {
      cancel();
      return;
    }
    setSelectingPlants(true);
    setSavedOutcome(false);
    setFields(freshFields());
    changeArea(initialArea);
  }

  function finish() {
    cancel();
    setSavedOutcome(true);
  }

  const plantSelection = mode
    ? {
        areaId: picking.plantArea,
        positions: picking.positionSet,
        onToggle: (id: string) =>
          setPositions((previous) =>
            previous.includes(id) ? previous.filter((value) => value !== id) : [...previous, id],
          ),
      }
    : undefined;
  return { mode, picking, kind, setKind, fields, setFields, savedOutcome, plantSelection, changeArea, toggle, finish };
}

// A new outcome starts today, with no notes and no weights.
function freshFields(): OutcomeFields {
  return { date: dayKey(), notes: '', weights: {} };
}
