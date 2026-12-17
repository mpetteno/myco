/*
 * The seed mixtures with the plant catalogue they name, each read through its shared query.
 * See docs/catalogues.md, "Seed mixtures".
 */

import { useQuery, useQueryClient } from '@tanstack/react-query';

import type { Catalogue } from '@/domain/catalogue/catalogue';
import type { SeedMixture } from '@/domain/catalogue/seedMixture';
import { catalogueSaved, plantsQuery, seedMixturesKey, seedMixturesQuery } from '@/features/catalogue/api/queries';
import { useCatalogueRefresh } from '@/features/catalogue/hooks/useCatalogueSection';
import type { CatalogueRefreshState } from '@/features/catalogue/hooks/useCatalogueSection';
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
  /** The state of that read, for the section's Refresh. */
  readonly refresh: CatalogueRefreshState;
  /** After a save: reads the catalogue again and returns its mixtures; rejects when a read fails. */
  readonly readMixtures: () => Promise<readonly SeedMixture[]>;
};

/** The mixtures and their plant catalogue; `onReset` runs before each reload the section asks for. */
export function useSeedMixtures(onReset: () => void): SeedMixtureLoad {
  const { t } = useI18n();
  const client = useQueryClient();
  const plants = useQuery(plantsQuery);
  const mixtures = useQuery(seedMixturesQuery);
  const data = plants.data && mixtures.data ? { catalogue: plants.data, mixtures: mixtures.data } : undefined;
  const problem = plants.error ?? mixtures.error;
  const refresh = useCatalogueRefresh(onReset);
  return {
    data,
    error: !data && problem && !plants.isFetching && !mixtures.isFetching ? errorText(problem, t) : '',
    reload: refresh.run,
    refresh,
    readMixtures: async () => {
      await catalogueSaved(client);
      return client.getQueryData<readonly SeedMixture[]>(seedMixturesKey) ?? [];
    },
  };
}
