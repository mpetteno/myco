/*
 * What the indications of a bed or of an area are read from: the references of the catalogue,
 * and the seed mixtures as the catalogue has them now, for a green manure.
 */

import { useQuery } from '@tanstack/react-query';

import type { ReferenceTablesWithCrops } from '@/domain/catalogue/referenceTables';
import type { SeedMixture } from '@/domain/catalogue/seedMixture';
import { referenceRead, seedMixturesQuery } from '@/features/catalogue/api/queries';
import { useWithPlantCatalogue } from '@/features/catalogue/hooks/useWithPlantCatalogue';

/** The references and the mixtures; each is absent until it is read, the mixtures when none is asked for. */
export type PlaceGuidanceRead = {
  readonly references: ReferenceTablesWithCrops | undefined;
  readonly mixtures: readonly SeedMixture[] | undefined;
};

export function usePlaceGuidance(withMixtures: boolean): PlaceGuidanceRead {
  const references = useWithPlantCatalogue(referenceRead).data;
  const mixtures = useQuery({ ...seedMixturesQuery, enabled: withMixtures }).data;
  return { references, mixtures };
}
