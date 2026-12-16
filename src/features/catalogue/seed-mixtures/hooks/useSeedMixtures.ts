/*
 * The seed mixtures with the plant catalogue they name, each read through its shared query.
 * See docs/catalogues.md, "Seed mixtures".
 */

import { useQuery, useQueryClient } from '@tanstack/react-query';

import type { Catalogue } from '@/domain/catalogue/catalogue';
import type { SeedMixture } from '@/domain/catalogue/seedMixture';
import {
  markOtherCatalogueReads,
  plantsQuery,
  reloadCatalogue,
  seedMixturesKey,
  seedMixturesQuery,
} from '@/features/catalogue/api/queries';
import { errorText } from '@/shared/errors/dataError';
import { useI18n } from '@/shared/i18n/I18nProvider';

export type SeedMixtureData = { readonly catalogue: Catalogue; readonly mixtures: readonly SeedMixture[] };

export type SeedMixtureLoad = {
  /** The catalogue and the mixtures as last read; undefined until both reads succeed. */
  readonly data: SeedMixtureData | undefined;
  /** Why a read failed, when there is nothing to show; or empty. */
  readonly error: string;
  /** Reads the whole catalogue again, after the screen dropped what it had open. */
  readonly reload: () => void;
  /** After a save: reads the mixtures again and returns them; rejects when the read fails. */
  readonly readMixtures: () => Promise<readonly SeedMixture[]>;
  /** Writes a change of the mixtures into the copy every screen reads. */
  readonly changeMixtures: (next: (current: readonly SeedMixture[]) => readonly SeedMixture[]) => void;
};

/** The mixtures and their plant catalogue; `onReset` runs before each reload the section asks for. */
export function useSeedMixtures(onReset: () => void): SeedMixtureLoad {
  const { t } = useI18n();
  const client = useQueryClient();
  const plants = useQuery(plantsQuery);
  const mixtures = useQuery(seedMixturesQuery);
  const data = plants.data && mixtures.data ? { catalogue: plants.data, mixtures: mixtures.data } : undefined;
  const problem = plants.error ?? mixtures.error;
  return {
    data,
    error: !data && problem && !plants.isFetching && !mixtures.isFetching ? errorText(problem, t) : '',
    reload: () => {
      onReset();
      void reloadCatalogue(client);
    },
    readMixtures: async () => {
      const { data: saved = [] } = await mixtures.refetch({ throwOnError: true });
      markOtherCatalogueReads(client, seedMixturesKey);
      return saved;
    },
    changeMixtures: (next) => {
      client.setQueryData<readonly SeedMixture[]>(seedMixturesKey, (current) => current && next(current));
      markOtherCatalogueReads(client, seedMixturesKey);
    },
  };
}
