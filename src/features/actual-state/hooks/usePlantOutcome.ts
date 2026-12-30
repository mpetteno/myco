/*
 * One recorded bed's plant outcome, held over outcomeReducer (utils/plantOutcome.ts): what the
 * bed's canvas, the outcome tools and the outcome dialogs read, and the actions named for what
 * they do. Plants are picked in any area of the bed; the shortcuts work on one area or on the
 * whole bed. Another recorded layout drops the action and the picked plants; an area left with no
 * plants is dropped. See docs/activities.md, "Record pickings, harvests and plant losses".
 */

import { useReducer } from 'react';

import type { Bed } from '@/domain/layout/bed';
import type { PlantOutcomeKind, PlantsInArea } from '@/domain/records/plantOutcomes';
import { outcomePlants, plantKey } from '@/features/actual-state/utils/outcomePlants';
import type { OutcomePlants } from '@/features/actual-state/utils/outcomePlants';
import { outcomeReducer, outcomeStart, plantCount, positionSets } from '@/features/actual-state/utils/plantOutcome';
import type { OutcomeFields, OutcomeState, PickedCrop } from '@/features/actual-state/utils/plantOutcome';
import type { PickedPositions, PlantCanvasSelection } from '@/features/layout-editor/planting/utils/plantSelection';
import { useChanged } from '@/shared/hooks/useChanged';
import { useToday } from '@/shared/hooks/useToday';

/** Where the outcome reads the bed from, and how it tells the bed which area it works on. */
export type PlantOutcomeOptions = {
  readonly bed: Bed;
  /** Names the recorded layout shown. */
  readonly layoutKey: string | undefined;
  /** False when the bed cannot record outcomes: the mode then never shows. */
  readonly enabled: boolean;
  /** Called with the area worked on, or undefined for the whole bed; the drawing goes to it with `focus`. */
  readonly onArea: (id: string | undefined, options: { focus: boolean }) => void;
};

/** One bed's outcome: the mode, the picked plants, the action and its fields, and what changes them. */
export type PlantOutcomeRecording = Omit<OutcomeState, 'selecting'> &
  Omit<OutcomePlants, 'dead'> & {
    /** The plants are being picked for an outcome. */
    readonly outcomeModeOn: boolean;
    readonly picked: PickedPositions;
    readonly pickedCount: number;
    readonly selectedCrop: PickedCrop | undefined;
    /** What the canvas draws as picked, while the mode is on. */
    readonly plantSelection: PlantCanvasSelection | undefined;
    /** Starts the mode on an area or on the whole bed, or ends it. */
    readonly toggle: (initialArea: string | undefined) => void;
    /** Works on an area, or on the whole bed. The drawing goes to it, unless `focus` is false. */
    readonly changeArea: (id?: string, options?: { focus?: boolean }) => void;
    /** Picks these plants of an area and no other of it. */
    readonly pickInArea: (picked: PlantsInArea) => void;
    readonly addPlants: (plants: readonly PlantsInArea[]) => void;
    readonly removePlants: (plants: readonly PlantsInArea[]) => void;
    readonly clearPlants: () => void;
    readonly chooseCrop: (key: string) => void;
    readonly showPositionList: (open: boolean) => void;
    readonly chooseKind: (kind: PlantOutcomeKind | undefined) => void;
    readonly changeFields: (fields: OutcomeFields) => void;
    /** The form found the plants changed: drops the action and the picked plants. */
    readonly reload: () => void;
    /** The outcome was saved: leaves the mode and says so. */
    readonly finish: () => void;
  };

/** Holds one bed's plant outcome. */
export function usePlantOutcome({ bed, layoutKey, enabled, onArea }: PlantOutcomeOptions): PlantOutcomeRecording {
  const today = useToday();
  const [state, send] = useReducer(outcomeReducer, today, outcomeStart);
  // First: the compiler keeps nothing made before a hook call and read after it.
  if (useChanged([layoutKey])) send({ type: 'layoutChanged' });
  const { selecting, ...shown } = state;
  // The compiler keeps the plants while the bed and the area stay the same: laying out and grouping
  // them runs over every one, about 18 ms for 20,000. The `Map` is made here, so the compiler knows
  // that reading it changes nothing; so is the `Set`.
  const {
    areas,
    layout,
    points,
    finished,
    dead: deadPlants,
    selectable,
    crops: groups,
  } = outcomePlants(bed, state.area);
  const crops = new Map(groups);
  const dead = new Set(deadPlants);
  const picked = positionSets(state.plants);
  const mode = selecting && enabled;

  if (state.area && !layout?.points.length) send({ type: 'areaEmptied' });

  function changeArea(id?: string, { focus = true }: { focus?: boolean } = {}) {
    send({ type: 'areaChanged', area: id });
    onArea(id, { focus });
  }

  return {
    ...shown,
    outcomeModeOn: mode,
    areas,
    layout,
    points,
    finished,
    selectable,
    crops,
    picked,
    pickedCount: plantCount(state.plants),
    selectedCrop: crops.get(state.cropKey),
    plantSelection: mode
      ? {
          picked,
          onToggle: (plant) => {
            // A tap on a dead plant picks nothing.
            if (dead.has(plantKey(plant))) return;
            send({ type: 'plantToggled', plant });
            onArea(plant.areaId, { focus: false });
          },
        }
      : undefined,
    toggle: (initialArea) => {
      send({ type: 'toggled', area: initialArea, today });
      if (!selecting) onArea(initialArea, { focus: true });
    },
    changeArea,
    pickInArea: (inArea) => send({ type: 'areaPicked', picked: inArea }),
    addPlants: (plants) => send({ type: 'plantsAdded', plants }),
    removePlants: (plants) => send({ type: 'plantsRemoved', plants }),
    clearPlants: () => send({ type: 'plantsCleared' }),
    chooseCrop: (key) => send({ type: 'cropChosen', key }),
    showPositionList: (open) => send({ type: 'positionListShown', open }),
    chooseKind: (kind) => send({ type: 'kindChosen', kind }),
    changeFields: (fields) => send({ type: 'fieldsChanged', fields }),
    reload: () => send({ type: 'reloadAsked' }),
    finish: () => send({ type: 'finished', today }),
  };
}
