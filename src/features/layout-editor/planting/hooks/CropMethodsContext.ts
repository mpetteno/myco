/*
 * How each crop of the open bed's row areas goes in, for the fields of an area. The bed editor of
 * a draft places it around its inspector; with nothing around them, as while a record is
 * corrected, the fields ask nothing. See docs/areas.md, "Transplant or direct sowing".
 */

import { createContext, useContext } from 'react';

import type { PatternRowArea } from '@/domain/layout/areaPlan';
import type { CropMethod } from '@/domain/seedbed/cropMethods';

/** The methods of the bed's crops, and how one is switched. */
export type CropMethods = {
  /** How a crop of an area goes in; undefined for one that stands in the garden, which the draft does not plant. */
  readonly of: (area: PatternRowArea, cropKey: string) => CropMethod | undefined;
  readonly choose: (area: PatternRowArea, cropKey: string, method: CropMethod) => void;
  /** The choice waits: the bed may not change now, or the plan shown is not the one saved. */
  readonly disabled: boolean;
};

export const CropMethodsContext = createContext<CropMethods | null>(null);

/** The methods of the bed around the field that asks, or null where none is chosen. */
export function useCropMethods(): CropMethods | null {
  return useContext(CropMethodsContext);
}
