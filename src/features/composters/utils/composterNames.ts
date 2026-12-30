/*
 * The names of a garden's composters as the garden drawing needs them: each measured, placed by
 * composterNamePlaces, and given back also as what it takes of the plan, for the beds' names to
 * keep clear of.
 */

import type { LayoutFootprint } from '@/domain/layout/bed';
import { composterBounds } from '@/domain/layout/composter';
import type { Composter } from '@/domain/layout/composter';
import { planRect } from '@/features/canvas/utils/screenBox';
import type { ScreenBox, ScreenView } from '@/features/canvas/utils/screenBox';

import { composterNamePlaces, composterNameWidthPx } from './composterNamePlaces';

/** Where the composters' names are drawn. */
export type ComposterNames = {
  /** The box of each name on the screen, by its composter's id; a name with no room has none. */
  readonly boxes: ReadonlyMap<string, ScreenBox>;
  /** What each name takes of the plan, under the id of its composter. */
  readonly footprints: readonly LayoutFootprint[];
};

/** The names of `composters` in a garden where `standing`, the beds and the composters, stand. */
export function composterNames(
  composters: readonly Composter[],
  view: ScreenView,
  standing: readonly LayoutFootprint[],
): ComposterNames {
  const named = composters.map((composter) => ({
    composter: composterBounds(composter),
    widthPx: composterNameWidthPx(composter.name),
  }));
  const boxes = composterNamePlaces(named, view, standing);
  return { boxes, footprints: [...boxes].map(([id, box]) => ({ id, ...planRect(box, view) })) };
}
