/*
 * The garden's crop colours for every drawing and list under a screen, and the colour each
 * crop is shown in. See docs/mixed-crop-planting.md, "Pattern choices".
 */

import { createContext, useContext, useMemo } from 'react';

import type { Bed } from '@/domain/layout/bed';
import { createCropColorMap, cropColorKey, cropColorKeys, gardenCropIdentities } from '@/domain/layout/cropColors';
import type { CropColorMap, CropColorIdentity } from '@/domain/layout/cropColors';
import { cropColorAt } from '@/features/layout-editor/planting/utils/cropColorAt';
import { useDarkMode } from '@/shared/theme/useTheme';

// Colour keys are JSON, which never holds a raw line break, so one joins them into a memo key.
const KEY_SEPARATOR = '\n';

export const CropColorIndexContext = createContext<CropColorMap | undefined>(undefined);

/** The colours of the screen's garden with the crops of `beds` added. The map is made again
 * only when the set of crops changes, not on every new array of the same crops. */
export function useGardenCropColors(beds: readonly Bed[]): CropColorMap {
  const inherited = useContext(CropColorIndexContext);
  const signature = cropColorKeys(gardenCropIdentities(beds)).join(KEY_SEPARATOR);
  // Kept by hand: made again only when the set of crops changes, so a new array of the same crops does not colour every crop again.
  return useMemo(
    () => createCropColorMap(signature ? signature.split(KEY_SEPARATOR) : [], inherited),
    [signature, inherited],
  );
}

/**
 * The colour each crop is shown in, for the theme: its place among the garden's crop colours,
 * with the crops of the `beds` a screen draws added. A crop not chosen yet has none.
 */
export function useCropColor(beds: readonly Bed[] = []): (crop: CropColorIdentity) => string | undefined {
  const colors = useGardenCropColors(beds);
  const dark = useDarkMode();
  return (crop) => {
    const index = colors.get(cropColorKey(crop));
    return index === undefined ? undefined : cropColorAt(index, dark);
  };
}
