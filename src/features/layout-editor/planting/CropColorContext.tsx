import { createContext, useContext, useMemo } from 'react';

import type { Bed } from '@/domain/layout/bed';
import { createCropColorMap, cropColorKey, gardenCropIdentities } from '@/domain/layout/cropColors';
import type { CropColorMap } from '@/domain/layout/cropColors';

export const CropColorContext = createContext<CropColorMap | undefined>(undefined);

export function useGardenCropColors(beds: readonly Bed[]): CropColorMap {
  const inherited = useContext(CropColorContext);
  const plants = gardenCropIdentities(beds);
  const signature = JSON.stringify([...new Set(plants.map(cropColorKey))].sort());
  return useMemo(() => createCropColorMap(plants, inherited), [signature, inherited]);
}
