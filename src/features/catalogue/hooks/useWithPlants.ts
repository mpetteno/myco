/*
 * A catalogue read made with the plant catalogue: its rows and the plants, each through its own
 * query, put together whenever either answers. The plants are the copy every screen shares, so a
 * crop the Crops list shows is never missing here. See docs/architecture.md, "Loaded data".
 */

import { useQuery } from '@tanstack/react-query';

import { plantsQuery } from '@/features/catalogue/api/queries';
import type { WithPlants } from '@/features/catalogue/api/queries';

/** The state of both parts of the read, as one read. */
export type ReadWithPlants<Data> = {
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
export function useWithPlants<Rows, Data>(
  read: WithPlants<Rows, Data>,
  { enabled = true }: { enabled?: boolean } = {},
): ReadWithPlants<Data> {
  const rows = useQuery({ ...read.rows, enabled });
  const plants = useQuery({ ...plantsQuery, enabled });
  return {
    data: rows.data === undefined || plants.data === undefined ? undefined : read.join(rows.data, plants.data),
    error: rows.error ?? plants.error,
    isError: rows.isError || plants.isError,
    isPending: rows.isPending || plants.isPending,
    isFetching: rows.isFetching || plants.isFetching,
    refetch: async () => {
      await Promise.all([rows.refetch(), plants.refetch()]);
    },
  };
}
