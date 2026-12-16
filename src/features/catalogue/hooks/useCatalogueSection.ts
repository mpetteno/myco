/*
 * What a catalogue section reads of one of the catalogue's queries: the data every screen
 * shares, the state of the read, a reload, and a way to write a saved or removed entry into the
 * shared copy. A read that is made again keeps what is shown. The section's own Refresh or Retry
 * reads the whole catalogue again, the administrator flag with it.
 * See docs/architecture.md, "Loaded data".
 */

import { useQuery, useQueryClient } from '@tanstack/react-query';

import { markOtherCatalogueReads, reloadCatalogue } from '@/features/catalogue/api/queries';
import { errorText } from '@/shared/errors/dataError';
import { useI18n } from '@/shared/i18n/I18nProvider';
import type { Query } from '@/shared/types/query';

export type CatalogueSectionLoad<Data> = {
  /** The data as last read; undefined until a read succeeds. */
  readonly data: Data | undefined;
  /** A read runs and there is nothing to show yet. */
  readonly loading: boolean;
  /** Why the read failed, when there is nothing to show; or empty. */
  readonly error: string;
  /** Reads the whole catalogue again, after the screen dropped what it had open. */
  readonly reload: () => void;
  /** Writes a saved or removed entry into the copy every screen reads; the other catalogue reads are made again. */
  readonly change: (next: (current: Data) => Data) => void;
};

/** The data of `query` for a section; `onReset` runs before each reload the section asks for. */
export function useCatalogueSection<Data>(query: Query<Data>, onReset: () => void): CatalogueSectionLoad<Data> {
  const { t } = useI18n();
  const client = useQueryClient();
  const { data, error, isFetching } = useQuery(query);
  return {
    data,
    loading: data === undefined && isFetching,
    error: data === undefined && error ? errorText(error, t) : '',
    reload: () => {
      onReset();
      void reloadCatalogue(client);
    },
    change: (next) => {
      client.setQueryData<Data>(query.queryKey, (current) => (current === undefined ? current : next(current)));
      markOtherCatalogueReads(client, query.queryKey);
    },
  };
}
