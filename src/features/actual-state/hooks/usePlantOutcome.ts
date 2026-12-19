/*
 * One recorded bed's plant outcome, held over outcomeReducer (utils/plantOutcome.ts): what the
 * bed's canvas, the outcome tools and the outcome dialogs read, and the actions named for what
 * they do. Another recorded layout drops the action and the picked plants; an area left with no
 * plants is dropped. See docs/activities.md, "Record pickings, harvests and plant losses".
 */

import { useReducer } from 'react';

import type { Bed } from '@/domain/layout/bed';
import type { PlantSnapshot } from '@/domain/layout/plantingPlan';
import { plantSelectionKey } from '@/domain/layout/plantingPlan';
import type { OutcomeLayout, PlantOutcomeKind } from '@/domain/records/plantOutcomes';
import { outcomeLayout } from '@/domain/records/plantOutcomes';
import { outcomeReducer, outcomeStart } from '@/features/actual-state/utils/plantOutcome';
import type { OutcomeFields, OutcomeState } from '@/features/actual-state/utils/plantOutcome';
import type { PlantCanvasSelection } from '@/features/layout-editor/planting/utils/plantSelection';
import { useChanged } from '@/shared/hooks/useChanged';
import { useToday } from '@/shared/hooks/useToday';

/** One crop of the picked area and the positions it holds. */
export type PickedCrop = { readonly crop: PlantSnapshot; readonly positions: string[] };

/** Where the outcome reads the bed from, and how it tells the bed which area it picked. */
export type PlantOutcomeOptions = {
  readonly bed: Bed;
  /** Names the recorded layout shown. */
  readonly layoutKey: string | undefined;
  /** False when the bed cannot record outcomes: the mode then never shows. */
  readonly enabled: boolean;
  /** Called with the picked area, or undefined when the area is cleared. */
  readonly onArea: (id: string | undefined) => void;
};

/** One bed's outcome: the mode, the picked plants, the action and its fields, and what changes them. */
export type PlantOutcome = Omit<OutcomeState, 'selecting'> & {
  /** The plants are being picked for an outcome. */
  readonly mode: boolean;
  readonly layout: OutcomeLayout | undefined;
  /** The positions of the picked area that hold a plant. */
  readonly selectable: readonly string[];
  readonly positionSet: ReadonlySet<string>;
  readonly crops: ReadonlyMap<string, PickedCrop>;
  readonly selectedCrop: PickedCrop | undefined;
  /** What the canvas draws as picked, while the mode is on. */
  readonly plantSelection: PlantCanvasSelection | undefined;
  /** Starts the mode on an area, or ends it. */
  readonly toggle: (initialArea: string | undefined) => void;
  readonly changeArea: (id?: string) => void;
  readonly choosePositions: (positions: readonly string[]) => void;
  readonly addPositions: (positions: readonly string[]) => void;
  readonly removePositions: (positions: readonly string[]) => void;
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
export function usePlantOutcome({ bed, layoutKey, enabled, onArea }: PlantOutcomeOptions): PlantOutcome {
  const today = useToday();
  const [state, send] = useReducer(outcomeReducer, today, outcomeStart);
  // First: the compiler keeps nothing made before a hook call and read after it.
  if (useChanged([layoutKey])) send({ type: 'layoutChanged' });
  const { selecting, ...shown } = state;
  // The compiler keeps the area's plants while the bed and the area stay the same, and the set
  // while the positions do: drawing the bed's plants takes about 18 ms for 20,000 of them. The
  // `Map` is made here, so the compiler knows that reading it changes nothing.
  const layout = state.area ? outcomeLayout(bed, state.area) : undefined;
  const selectable = layout?.points.map((point) => point.positionId) ?? [];
  const crops = new Map(cropGroups(layout));
  const positionSet = new Set(state.positions);
  const mode = selecting && enabled;

  if (state.area && !layout?.points.length) send({ type: 'areaEmptied' });

  function changeArea(id?: string) {
    send({ type: 'areaChanged', area: id });
    onArea(id);
  }

  return {
    ...shown,
    mode,
    layout,
    selectable,
    positionSet,
    crops,
    selectedCrop: crops.get(state.cropKey),
    plantSelection: mode
      ? { areaId: state.area, positions: positionSet, onToggle: (id) => send({ type: 'positionToggled', id }) }
      : undefined,
    toggle: (initialArea) => {
      send({ type: 'toggled', area: initialArea, today });
      if (!selecting) onArea(initialArea);
    },
    changeArea,
    choosePositions: (positions) => send({ type: 'positionsChosen', positions }),
    addPositions: (positions) => send({ type: 'positionsAdded', positions }),
    removePositions: (positions) => send({ type: 'positionsRemoved', positions }),
    chooseCrop: (key) => send({ type: 'cropChosen', key }),
    showPositionList: (open) => send({ type: 'positionListShown', open }),
    chooseKind: (kind) => send({ type: 'kindChosen', kind }),
    changeFields: (fields) => send({ type: 'fieldsChanged', fields }),
    reload: () => send({ type: 'reloadAsked' }),
    finish: () => send({ type: 'finished', today }),
  };
}

// The area's positions grouped by crop, in the order the crops first appear, keyed by crop.
function cropGroups(layout: OutcomeLayout | undefined): [string, PickedCrop][] {
  const groups = new Map<string, PickedCrop>();
  for (const point of layout?.points ?? []) {
    const key = plantSelectionKey(point.crop);
    const group = groups.get(key) ?? { crop: point.crop, positions: [] };
    group.positions.push(point.positionId);
    groups.set(key, group);
  }
  return [...groups];
}
