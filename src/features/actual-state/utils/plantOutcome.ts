/*
 * Recording what happened to the plants of a recorded bed, as one reducer: the selection mode,
 * the area the tools work on, or the whole bed, the plants picked in any area, the crop shortcut,
 * the list of positions, the action chosen and its form fields. Leaving the mode clears all of them; another recorded layout drops
 * the action, the picked plants and the list. usePlantOutcome holds it for one bed.
 * See docs/activities.md, "Record pickings, harvests and plant losses".
 */

import type { CropSnapshot } from '@/domain/layout/cropSnapshot';
import { cropSelectionKey } from '@/domain/layout/cropSnapshot';
import type { PatternPoint } from '@/domain/layout/planPreviewRows';
import type { PlantOutcomeKind, PlantsInArea } from '@/domain/records/plantOutcomes';
import type { PickedPositions, PlantPosition } from '@/features/layout-editor/planting/utils/plantSelection';

/** One crop and its plants, in each area they stand in. */
export type PickedCrop = { readonly crop: CropSnapshot; readonly areas: readonly PlantsInArea[] };

// What picking reads of a plant.
type OutcomePoint = Pick<PatternPoint, 'areaId' | 'positionId' | 'crop'>;

/** The fields of the outcome form: the day, the notes and a weight for each crop. */
export type OutcomeFields = { date: string; notes: string; weights: Record<string, string> };

/** One bed's outcome mode. */
export type OutcomeState = {
  /** The plants are being picked for an outcome. */
  readonly selecting: boolean;
  readonly kind: PlantOutcomeKind | undefined;
  readonly fields: OutcomeFields;
  /** The last outcome was saved, until the mode starts again. */
  readonly saved: boolean;
  /** The area the shortcuts work on; all of the bed without one. */
  readonly area: string | undefined;
  /** The plants picked, in any area of the bed. */
  readonly plants: readonly PlantsInArea[];
  /** The crop the shortcuts pick or drop. */
  readonly cropKey: string;
  readonly positionListOpen: boolean;
};

/** What changes the outcome mode, each event named for what happened. */
export type OutcomeEvent =
  // The mode starts on an area, or ends.
  | { readonly type: 'toggled'; readonly area: string | undefined; readonly today: string }
  | { readonly type: 'areaChanged'; readonly area: string | undefined }
  // The picked area has no plants left to pick.
  | { readonly type: 'areaEmptied' }
  // A plant picked or left out on the drawing: the shortcuts move to its area.
  | { readonly type: 'plantToggled'; readonly plant: PlantPosition }
  // The plants picked in one area, all at once.
  | { readonly type: 'areaPicked'; readonly picked: PlantsInArea }
  | { readonly type: 'plantsAdded'; readonly plants: readonly PlantsInArea[] }
  | { readonly type: 'plantsRemoved'; readonly plants: readonly PlantsInArea[] }
  | { readonly type: 'plantsCleared' }
  | { readonly type: 'cropChosen'; readonly key: string }
  | { readonly type: 'positionListShown'; readonly open: boolean }
  | { readonly type: 'kindChosen'; readonly kind: PlantOutcomeKind | undefined }
  | { readonly type: 'fieldsChanged'; readonly fields: OutcomeFields }
  // The form found the plants changed and reads them again.
  | { readonly type: 'reloadAsked' }
  | { readonly type: 'finished'; readonly today: string }
  // Another recorded layout is shown.
  | { readonly type: 'layoutChanged' };

/** The mode off, with a fresh form for `today`. */
export function outcomeStart(today: string): OutcomeState {
  return {
    selecting: false,
    kind: undefined,
    fields: freshFields(today),
    saved: false,
    area: undefined,
    plants: [],
    cropKey: '',
    positionListOpen: false,
  };
}

/** The plants of `points` in each area they stand in, areas and positions in the order of the points. */
export function plantsOf(points: readonly PlantPosition[]): PlantsInArea[] {
  const areas = new Map<string, string[]>();
  for (const { areaId, positionId } of points) {
    const positions = areas.get(areaId) ?? [];
    positions.push(positionId);
    areas.set(areaId, positions);
  }
  return [...areas].map(([areaId, positions]) => ({ areaId, positions }));
}

/** The positions of each area as sets, to look them up. */
export const positionSets = (plants: readonly PlantsInArea[]): PickedPositions =>
  new Map(plants.map(({ areaId, positions }) => [areaId, new Set(positions)]));

/** How many plants there are in all the areas. */
export const plantCount = (plants: readonly PlantsInArea[]): number =>
  plants.reduce((sum, { positions }) => sum + positions.length, 0);

/** How many of the plants are picked. */
export const pickedAmong = (plants: readonly PlantsInArea[], picked: PickedPositions): number =>
  plants.reduce((sum, { areaId, positions }) => {
    const here = picked.get(areaId);
    return here ? sum + positions.filter((id) => here.has(id)).length : sum;
  }, 0);

/** Plants by crop, keyed by crop, in the order the crops first appear. */
export function plantsByCrop(points: readonly OutcomePoint[]): Map<string, PickedCrop> {
  const crops = new Map<string, OutcomePoint[]>();
  for (const point of points) {
    const key = cropSelectionKey(point.crop);
    const group = crops.get(key) ?? [];
    group.push(point);
    crops.set(key, group);
  }
  return new Map([...crops].map(([key, group]) => [key, { crop: group[0].crop, areas: plantsOf(group) }]));
}

/** The plants picked, by crop. A crop with none picked is left out. */
export const pickedCrops = (points: readonly OutcomePoint[], picked: PickedPositions): Map<string, PickedCrop> =>
  plantsByCrop(points.filter((point) => picked.get(point.areaId)?.has(point.positionId)));

export function outcomeReducer(state: OutcomeState, event: OutcomeEvent): OutcomeState {
  switch (event.type) {
    case 'toggled':
      if (state.selecting) return { ...outcomeStart(event.today), saved: state.saved };
      return {
        ...workingOn(state, event.area),
        selecting: true,
        saved: false,
        plants: [],
        fields: freshFields(event.today),
      };
    case 'areaChanged':
      return workingOn(state, event.area);
    case 'areaEmptied':
      return { ...state, area: undefined };
    case 'plantToggled':
      return { ...workingOn(state, event.plant.areaId), plants: toggled(state.plants, event.plant) };
    case 'areaPicked':
      return { ...state, plants: withArea(state.plants, event.picked) };
    case 'plantsAdded':
      return { ...state, plants: event.plants.reduce(withAdded, state.plants) };
    case 'plantsRemoved':
      return { ...state, plants: event.plants.reduce(withRemoved, state.plants) };
    case 'plantsCleared':
      return { ...state, plants: [] };
    case 'cropChosen':
      return { ...state, cropKey: event.key };
    case 'positionListShown':
      return { ...state, positionListOpen: event.open };
    case 'kindChosen':
      return { ...state, kind: event.kind };
    case 'fieldsChanged':
      return { ...state, fields: event.fields };
    case 'reloadAsked':
      return { ...state, kind: undefined, plants: [] };
    case 'finished':
      return { ...outcomeStart(event.today), saved: true };
    case 'layoutChanged':
      return { ...state, kind: undefined, plants: [], positionListOpen: false };
  }
}

// The shortcuts work on another area, or on the whole bed: the crop chosen may not be there.
function workingOn(state: OutcomeState, area: string | undefined): OutcomeState {
  return area === state.area ? state : { ...state, area, cropKey: '' };
}

const positionsIn = (plants: readonly PlantsInArea[], areaId: string): readonly string[] =>
  plants.find((area) => area.areaId === areaId)?.positions ?? [];

// The plants with those of one area replaced; an area left with none is dropped.
function withArea(plants: readonly PlantsInArea[], picked: PlantsInArea): readonly PlantsInArea[] {
  const others = plants.filter(({ areaId }) => areaId !== picked.areaId);
  return picked.positions.length ? [...others, picked] : others;
}

function withAdded(plants: readonly PlantsInArea[], { areaId, positions }: PlantsInArea): readonly PlantsInArea[] {
  return withArea(plants, { areaId, positions: [...new Set([...positionsIn(plants, areaId), ...positions])] });
}

function withRemoved(plants: readonly PlantsInArea[], { areaId, positions }: PlantsInArea): readonly PlantsInArea[] {
  const removed = new Set(positions);
  return withArea(plants, { areaId, positions: positionsIn(plants, areaId).filter((id) => !removed.has(id)) });
}

function toggled(plants: readonly PlantsInArea[], { areaId, positionId }: PlantPosition): readonly PlantsInArea[] {
  const change = positionsIn(plants, areaId).includes(positionId) ? withRemoved : withAdded;
  return change(plants, { areaId, positions: [positionId] });
}

// A new outcome starts on the day, with no notes and no weights.
function freshFields(today: string): OutcomeFields {
  return { date: today, notes: '', weights: {} };
}
