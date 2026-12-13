import { createContext, useContext, useMemo } from 'react';

import type { Bed } from '@/features/beds/bed';

import { createCropColorMap, cropColorKey, gardenCropIdentities } from './patternColors';
import type { CropColorMap } from './patternColors';

export const CropColorContext = createContext<CropColorMap | undefined>(undefined);

export function useGardenCropColors(beds: readonly Bed[]): CropColorMap {
  const inherited = useContext(CropColorContext);
  const plants = gardenCropIdentities(beds);
  const signature = JSON.stringify([...new Set(plants.map(cropColorKey))].sort());
  return useMemo(() => createCropColorMap(plants, inherited), [signature, inherited]);
}
