import { createContext, useContext, useMemo } from 'react';

import type { Bed } from '@/domain/layout/bed';
import { createCropColorMap, cropColorKey, gardenCropIdentities } from '@/domain/layout/cropColors';
import type { CropColorMap, CropIdentity } from '@/domain/layout/cropColors';

export const CropColorContext = createContext<CropColorMap | undefined>(undefined);

export function useGardenCropColors(beds: readonly Bed[]): CropColorMap {
  const inherited = useContext(CropColorContext);
  const plants = gardenCropIdentities(beds);
  const signature = JSON.stringify([...new Set(plants.map(cropColorKey))].sort());
  return useMemo(() => createCropColorMap(identitiesOf(signature), inherited), [signature, inherited]);
}

// The crops a signature lists. The map depends only on these keys, so it is rebuilt only when
// the set of crops changes, not on every new array of the same crops.
function identitiesOf(signature: string): CropIdentity[] {
  return (JSON.parse(signature) as string[]).map((key) => {
    const [id, cultivarId] = JSON.parse(key) as [string, string | null];
    return { id, cultivarId: cultivarId ?? undefined };
  });
}
