/*
 * What a catalogue section shows of one of the catalogue's reads: the data every screen
 * shares, whether the person administers the catalogue, the state of the read and a reload.
 * The flag is read beside the data, and the section shows nothing until both are known; a
 * failed check counts as a reader, as the page says. A read that is made again keeps what is
 * shown. The section's own Refresh or Retry reads the whole catalogue again, the flag with it,
 * and keeps whether that read runs and why it failed, for the Refresh to show.
 * See docs/architecture.md, "Loaded data".
 */

import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { reloadCatalogue } from '@/features/catalogue/api/queries';
import { useCatalogueAdmin } from '@/features/catalogue/hooks/useCatalogueAdmin';
import { errorText } from '@/shared/errors/dataError';
import { useI18n } from '@/shared/i18n/I18nProvider';

export type CatalogueSectionLoad<Data> = {
  /** The data as last read; undefined until a read succeeds and the flag is known. */
  readonly data: Data | undefined;
  /** The person administers the catalogue; false while the check fails. */
  readonly isAdmin: boolean;
  /** Why the read failed, when there is nothing to show and no read runs; or empty. */
  readonly error: string;
  /** Reads the whole catalogue again, after the screen dropped what it had open. */
  readonly reload: () => void;
  /** The state of that read, for the section's Refresh. */
  readonly refresh: CatalogueRefreshState;
};

/** What a section needs of a read: a query's, or one made with the plants (`useWithPlantCatalogue`). */
export type SectionRead<Data> = {
  readonly data: Data | undefined;
  readonly error: Error | null;
  readonly isFetching: boolean;
};

/** A read of the whole catalogue that a section asked for. */
export type CatalogueRefreshState = {
  /** Reads the whole catalogue again; what is shown stays while it reads. */
  readonly run: () => void;
  /** The read runs. */
  readonly running: boolean;
  /** Why the last read failed; or empty. */
  readonly error: string;
};

/** The data of `read` for a section; `onReset` runs before each reload the section asks for. */
export function useCatalogueSection<Data>(
  { data, error, isFetching }: SectionRead<Data>,
  onReset: () => void,
): CatalogueSectionLoad<Data> {
  const { t } = useI18n();
  const admin = useCatalogueAdmin();
  const refresh = useCatalogueRefresh(onReset);
  return {
    data: admin.known ? data : undefined,
    isAdmin: admin.value,
    error: data === undefined && error && !isFetching ? errorText(error, t) : '',
    reload: refresh.run,
    refresh,
  };
}

/** A read of the whole catalogue, and its state; `onReset` runs before each one. */
export function useCatalogueRefresh(onReset: () => void = () => {}): CatalogueRefreshState {
  const { t } = useI18n();
  const client = useQueryClient();
  const [running, setRunning] = useState(false);
  const [failure, setFailure] = useState<unknown>();
  return {
    run: () => {
      onReset();
      setRunning(true);
      setFailure(undefined);
      void reloadCatalogue(client).then(
        () => setRunning(false),
        (problem: unknown) => {
          setRunning(false);
          setFailure(problem);
        },
      );
    },
    running,
    error: failure === undefined ? '' : errorText(failure, t),
  };
}
