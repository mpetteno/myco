/*
 * Recording what happened to the plants of a recorded bed, as one reducer: the selection mode,
 * the area and the plants picked in it, the crop shortcut, the list of positions, the action
 * chosen and its form fields. Leaving the mode clears all of them; another recorded layout drops
 * the action, the picked plants and the list. usePlantOutcome holds it for one bed.
 * See docs/activities.md, "Record pickings, harvests and plant losses".
 */

import type { CropSnapshot } from '@/domain/layout/cropSnapshot';
import { cropSelectionKey } from '@/domain/layout/cropSnapshot';
import type { PatternPoint } from '@/domain/layout/planPreviewRows';
import type { PlantOutcomeKind } from '@/domain/records/plantOutcomes';

/** One crop of the picked area and the positions it holds. */
export type PickedCrop = { readonly crop: CropSnapshot; readonly positions: string[] };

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
  /** The area the plants are picked in. */
  readonly area: string | undefined;
  readonly positions: readonly string[];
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
  | { readonly type: 'positionToggled'; readonly id: string }
  | { readonly type: 'positionsChosen'; readonly positions: readonly string[] }
  | { readonly type: 'positionsAdded'; readonly positions: readonly string[] }
  | { readonly type: 'positionsRemoved'; readonly positions: readonly string[] }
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
    positions: [],
    cropKey: '',
    positionListOpen: false,
  };
}

/**
 * The plants picked, by crop: each crop with its picked positions, in the order of its first
 * picked plant as the area draws them. A crop with none picked is left out.
 */
export function pickedCrops(
  points: readonly Pick<PatternPoint, 'positionId' | 'crop'>[],
  picked: ReadonlySet<string>,
): Map<string, PickedCrop> {
  const groups = new Map<string, PickedCrop>();
  for (const point of points) {
    if (!picked.has(point.positionId)) continue;
    const key = cropSelectionKey(point.crop);
    const group = groups.get(key) ?? { crop: point.crop, positions: [] };
    group.positions.push(point.positionId);
    groups.set(key, group);
  }
  return groups;
}

export function outcomeReducer(state: OutcomeState, event: OutcomeEvent): OutcomeState {
  switch (event.type) {
    case 'toggled':
      if (state.selecting) return { ...outcomeStart(event.today), saved: state.saved };
      return { ...pickedIn(state, event.area), selecting: true, saved: false, fields: freshFields(event.today) };
    case 'areaChanged':
      return pickedIn(state, event.area);
    case 'areaEmptied':
      return { ...state, area: undefined };
    case 'positionToggled':
      return {
        ...state,
        positions: state.positions.includes(event.id)
          ? state.positions.filter((id) => id !== event.id)
          : [...state.positions, event.id],
      };
    case 'positionsChosen':
      return { ...state, positions: event.positions };
    case 'positionsAdded':
      return { ...state, positions: [...new Set([...state.positions, ...event.positions])] };
    case 'positionsRemoved':
      return { ...state, positions: state.positions.filter((id) => !event.positions.includes(id)) };
    case 'cropChosen':
      return { ...state, cropKey: event.key };
    case 'positionListShown':
      return { ...state, positionListOpen: event.open };
    case 'kindChosen':
      return { ...state, kind: event.kind };
    case 'fieldsChanged':
      return { ...state, fields: event.fields };
    case 'reloadAsked':
      return { ...state, kind: undefined, positions: [] };
    case 'finished':
      return { ...outcomeStart(event.today), saved: true };
    case 'layoutChanged':
      return { ...state, kind: undefined, positions: [], positionListOpen: false };
  }
}

// Plants are picked in another area, or in none: none of the last area's stay picked.
function pickedIn(state: OutcomeState, area: string | undefined): OutcomeState {
  return { ...state, area, positions: [], cropKey: '' };
}

// A new outcome starts on the day, with no notes and no weights.
function freshFields(today: string): OutcomeFields {
  return { date: today, notes: '', weights: {} };
}
