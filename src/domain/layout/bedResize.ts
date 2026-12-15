/*
 * Resizing a bed by one of its eight handles: the dragged edge or corner goes to the 5 cm grid
 * and the opposite one stays. The areas are scaled with the bed, and the resize is refused when
 * they no longer fit, or when the bed would leave the garden or lie over something else.
 * See docs/planting.md, "Lay out the garden".
 */

import { english } from '@/shared/i18n/i18n';
import type { TranslationKey, Translator } from '@/shared/i18n/i18n';

import { areasFit } from './areaPlan';
import { bedsOverlap, isInsideGarden } from './bed';
import type { Bed, LayoutFootprint } from './bed';
import type { BedPosition } from './bedMovement';
import { GRID_SIZE_CM, snapToGridCm, isOnGridCm } from './garden';
import type { GardenDimensions } from './garden';
import { resizeBedContents } from './resizeBedContents';

export const RESIZE_HANDLES = [
  'top-left',
  'top-middle',
  'top-right',
  'middle-left',
  'middle-right',
  'bottom-left',
  'bottom-middle',
  'bottom-right',
] as const;

export type ResizeHandle = (typeof RESIZE_HANDLES)[number];

// Who hears why a resize was refused, and in which language.
type BlockedResize = { readonly t: Translator; readonly onBlocked: (message: string | null) => void };

/** What a resized bed must stay clear of, and who hears why a resize was refused. */
export type ResizeSurroundings = {
  readonly garden: GardenDimensions;
  readonly beds: readonly LayoutFootprint[];
  readonly blocked?: BlockedResize;
};

export function getResizeHandlePosition(bed: Bed, handle: ResizeHandle): BedPosition {
  return {
    xCm: bed.xCm + handleOffset(handle, ['left', 'right'], bed.widthCm),
    yCm: bed.yCm + handleOffset(handle, ['top', 'bottom'], bed.lengthCm),
  };
}

/** Whether a rectangle may stand where it is. Pasting a bed and resizing an area ask it too. */
export function canResizeBed(bed: Bed, garden: GardenDimensions, beds: readonly LayoutFootprint[]): boolean {
  return bedResizeError(bed, garden, beds) === null;
}

/** Why a resized bed cannot be placed, as the key of the message to show. */
export function bedResizeError(
  bed: Bed,
  garden: GardenDimensions,
  beds: readonly LayoutFootprint[],
): TranslationKey | null {
  const onGrid = [bed.xCm, bed.yCm, bed.widthCm, bed.lengthCm].every(isOnGridCm);
  if (!onGrid || bed.widthCm < GRID_SIZE_CM || bed.lengthCm < GRID_SIZE_CM) return 'editor.geometryInvalid';
  if (!isInsideGarden(bed, garden)) return 'editor.bedOutside';
  if (!areasFit(bed.areaPlan, bed)) return 'planting.validation.areaInside';
  if (beds.some((other) => other.id !== bed.id && bedsOverlap(bed, other))) return 'editor.bedOverlap';
  return null;
}

export function getResizedBed(
  original: Bed,
  handle: ResizeHandle,
  pointer: BedPosition,
  { garden, beds, blocked }: ResizeSurroundings,
): Bed | null {
  if (!Number.isFinite(pointer.xCm) || !Number.isFinite(pointer.yCm)) return null;
  let leftCm = original.xCm;
  let topCm = original.yCm;
  let rightCm = leftCm + original.widthCm;
  let bottomCm = topCm + original.lengthCm;

  if (handle.includes('left')) leftCm = Math.max(0, Math.min(rightCm - GRID_SIZE_CM, snapToGridCm(pointer.xCm)));
  if (handle.includes('right'))
    rightCm = Math.min(garden.widthCm, Math.max(leftCm + GRID_SIZE_CM, snapToGridCm(pointer.xCm)));
  if (handle.includes('top')) topCm = Math.max(0, Math.min(bottomCm - GRID_SIZE_CM, snapToGridCm(pointer.yCm)));
  if (handle.includes('bottom'))
    bottomCm = Math.min(garden.lengthCm, Math.max(topCm + GRID_SIZE_CM, snapToGridCm(pointer.yCm)));

  const bounds = {
    ...original,
    xCm: leftCm,
    yCm: topCm,
    widthCm: rightCm - leftCm,
    lengthCm: bottomCm - topCm,
  };
  const t = blocked?.t ?? english;
  const resized = resizeBedContents(original, bounds, t);
  const problem = bedResizeError(resized.bed, garden, beds);
  const error = resized.error ?? (problem && t(problem));
  blocked?.onBlocked(error);
  return error ? null : resized.bed;
}

// How far a handle is from the bed's start on one axis: at the start, at the end or halfway.
function handleOffset(handle: ResizeHandle, [startSide, endSide]: readonly [string, string], sizeCm: number): number {
  if (handle.includes(startSide)) return 0;
  if (handle.includes(endSide)) return sizeCm;
  return sizeCm / 2;
}
