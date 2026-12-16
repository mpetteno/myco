/*
 * The reference catalogue behind the seedbed's sowing advice, read through the shared query
 * only when the garden has a region. Undefined while it is read, null when the read failed;
 * retry reads again.
 */

import { useQuery } from '@tanstack/react-query';

import type { ReferenceData } from '@/domain/catalogue/referenceModel';
import { referenceQuery } from '@/features/catalogue/api/queries';

/** The references as read and a way to read them again. */
export type SeedbedReferences = {
  /** Undefined while reading, null after a failed read. */
  readonly references: ReferenceData | null | undefined;
  readonly retry: () => void;
};

export function useSeedbedReferences(region: string | undefined): SeedbedReferences {
  const { data, isError, isFetching, refetch } = useQuery({ ...referenceQuery, enabled: !!region });
  return { references: data ?? (isError && !isFetching ? null : undefined), retry: () => void refetch() };
}
