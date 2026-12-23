/*
 * A catalogue read made with the plant catalogue: its rows and the plants, each through its own
 * query, put together whenever either answers. The plants are the copy every screen shares, so a
 * crop the Crops list shows is never missing here. See docs/architecture.md, "Loaded data".
 */

import { useQuery } from '@tanstack/react-query';

import { plantCatalogueQuery } from '@/features/catalogue/api/queries';
import type { WithPlants } from '@/features/catalogue/api/queries';

/** The state of both parts of the read, as one read. */
export type ReadWithPlantCatalogue<Data> = {
  /** The data from both parts as last read; undefined until both answered. */
  readonly data: Data | undefined;
  /** Why a part failed, or null. */
  readonly error: Error | null;
  readonly isError: boolean;
  /** A part has not answered yet. */
  readonly isPending: boolean;
  /** A part is being read. */
  readonly isFetching: boolean;
  /** Reads both parts again. */
  readonly refetch: () => Promise<void>;
};

/** The data of `read`; with `enabled` false nothing is read. */
export function useWithPlantCatalogue<Rows, Data>(
  read: WithPlants<Rows, Data>,
  { enabled = true }: { enabled?: boolean } = {},
): ReadWithPlantCatalogue<Data> {
  const rows = useQuery({ ...read.rows, enabled });
  const plantCatalogue = useQuery({ ...plantCatalogueQuery, enabled });
  return {
    data:
      rows.data === undefined || plantCatalogue.data === undefined
        ? undefined
        : read.join(rows.data, plantCatalogue.data),
    error: rows.error ?? plantCatalogue.error,
    isError: rows.isError || plantCatalogue.isError,
    isPending: rows.isPending || plantCatalogue.isPending,
    isFetching: rows.isFetching || plantCatalogue.isFetching,
    refetch: async () => {
      await Promise.all([rows.refetch(), plantCatalogue.refetch()]);
    },
  };
}
