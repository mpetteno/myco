/*
 * The reference catalogue behind the seedbed's sowing advice, read with the plants
 * only when the garden has a region. Undefined while it is read, null when the read failed;
 * retry reads again.
 */

import type { ReferenceTablesWithCrops } from '@/domain/catalogue/referenceTables';
import { referenceRead } from '@/features/catalogue/api/queries';
import { useWithPlantCatalogue } from '@/features/catalogue/hooks/useWithPlantCatalogue';

/** The references as read and a way to read them again. */
export type SeedbedReferences = {
  /** Undefined while reading, null after a failed read. */
  readonly references: ReferenceTablesWithCrops | null | undefined;
  readonly retry: () => void;
};

export function useSeedbedReferences(region: string | undefined): SeedbedReferences {
  const { data, isError, isFetching, refetch } = useWithPlantCatalogue(referenceRead, { enabled: !!region });
  return { references: data ?? (isError && !isFetching ? null : undefined), retry: () => void refetch() };
}
