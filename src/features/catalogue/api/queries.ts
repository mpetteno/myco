/*
 * The catalogue's queries: what each read is kept under in the store of loaded data, and the
 * call that makes it. The administrator flag is one query; every read that carries the flag takes
 * it from there. The mulch materials and the reference catalogue are read with the plants: their
 * own rows, put together with the plants query's copy when they are read, so no table is asked
 * for twice and the plants are the same everywhere. See docs/architecture.md, "Loaded data".
 */

import type { QueryClient, QueryKey } from '@tanstack/react-query';

import type { Catalogue } from '@/domain/catalogue/catalogue';
import type { TranslationData } from '@/domain/catalogue/catalogueTranslation';
import { livingMulchTypes } from '@/domain/catalogue/mulchCatalogue';
import type { MulchCatalogue, StoredMulch } from '@/domain/catalogue/mulchCatalogue';
import type { GroundCatalogue } from '@/domain/catalogue/productCatalogue';
import type { ReferenceData, ReferenceTables } from '@/domain/catalogue/referenceModel';
import type { SeedMixture } from '@/domain/catalogue/seedMixture';
import { isCatalogueAdmin, loadCatalogue } from '@/features/catalogue/api/catalogueRepository';
import { loadTranslations } from '@/features/catalogue/localization/api/translationRepository';
import { loadMulchCatalogue } from '@/features/catalogue/mulch-materials/api/mulchCatalogueRepository';
import { loadGroundCatalogue } from '@/features/catalogue/products/api/groundRepository';
import { loadReferenceData } from '@/features/catalogue/reference/api/referenceRepository';
import { loadSeedMixtures } from '@/features/catalogue/seed-mixtures/api/seedMixtureRepository';
import { dataError, toDataError } from '@/shared/errors/dataError';
import type { Query } from '@/shared/types/query';

/** The first word of every catalogue key: it names them all at once. */
export const catalogueKey = ['catalogue'] as const;

const administratorKey = ['catalogue', 'administrator'] as const;

const mulchKey = ['catalogue', 'mulch'] as const;

const plantsKey = ['catalogue', 'plants'] as const;

const seedMixturesKey = ['catalogue', 'seed-mixtures'] as const;

const referenceKey = ['catalogue', 'reference'] as const;

const productsKey = ['catalogue', 'products'] as const;

const translationsKey = ['catalogue', 'translations'] as const;

// The entries forms wrote while the catalogue could not be read again, each kept under the
// form's save name and the entry's id until the catalogue is read again (writtenEntry).
const writtenKey = ['catalogue', 'written'] as const;

/**
 * A read made of one query's rows and the plant catalogue, put together each time either answers.
 * No query keeps a copy of the plants: a copy would stay as it was when the rows were read, while
 * the plants are read again on their own.
 */
export type WithPlants<Rows, Data> = {
  /** The read of the rows. */
  readonly rows: Query<Rows>;
  /** The data of the screens, from the rows and the plant catalogue. */
  readonly join: (rows: Rows, plants: Catalogue) => Data;
};

/** Whether the signed-in person administers the catalogue. */
export const administratorQuery: Query<boolean> = { queryKey: administratorKey, queryFn: isCatalogueAdmin };

/** Families, crops, cultivars and companion rules. */
export const plantsQuery: Query<Catalogue> = { queryKey: plantsKey, queryFn: withAdministrator(loadCatalogue) };

export const seedMixturesQuery: Query<SeedMixture[]> = { queryKey: seedMixturesKey, queryFn: loadSeedMixtures };

// The saved mulch materials and categories; the living choices come with the plants.
const mulchQuery: Query<StoredMulch> = { queryKey: mulchKey, queryFn: loadMulchCatalogue };

/** The saved materials, then the plants of the plant catalogue that allow living mulch. */
export const mulchRead: WithPlants<StoredMulch, MulchCatalogue> = {
  rows: mulchQuery,
  join: (stored, plants) => ({
    types: [...stored.types, ...livingMulchTypes(plants, stored.categories)],
    categories: stored.categories,
    plants,
    isAdmin: plants.isAdmin,
  }),
};

// Care guidance, depths, rotation rules, planting calendars and mulch categories.
const referenceQuery: Query<ReferenceTables> = { queryKey: referenceKey, queryFn: loadReferenceData };

/** The reference tables, with the plant catalogue they describe. */
export const referenceRead: WithPlants<ReferenceTables, ReferenceData> = {
  rows: referenceQuery,
  join: (tables, plants) => ({ ...tables, plants, isAdmin: plants.isAdmin }),
};

/** Products, their categories and preparation rates. */
export const productsQuery: Query<GroundCatalogue> = {
  queryKey: productsKey,
  queryFn: withAdministrator(loadGroundCatalogue),
};

/** Every translatable entry with its saved translations. */
export const translationsQuery: Query<TranslationData> = {
  queryKey: translationsKey,
  queryFn: withAdministrator(loadTranslations),
};

/** The data of `read`, each part taken from the store while it is trusted, else read. */
export async function fetchWithPlants<Rows, Data>(client: QueryClient, read: WithPlants<Rows, Data>): Promise<Data> {
  const [rows, plants] = await Promise.all([client.fetchQuery(read.rows), client.fetchQuery(plantsQuery)]);
  return read.join(rows, plants);
}

/**
 * Marks every catalogue read out of date and reads those on screen again. Resolves once they
 * were read; rejects with the failure of one that could not be read.
 */
export async function reloadCatalogue(client: QueryClient): Promise<void> {
  await client.invalidateQueries({ queryKey: catalogueKey, refetchType: 'none' });
  // The flag first: the reads that carry it take it from the store, so it is asked for once.
  await client.refetchQueries({ queryKey: administratorKey, type: 'active' }, { throwOnError: true });
  await client.refetchQueries(
    { queryKey: catalogueKey, type: 'active', predicate: (query) => !isKeptApart(query.queryKey) },
    { throwOnError: true },
  );
  client.removeQueries({ queryKey: writtenKey });
}

/**
 * The entry a form saved under `name` wrote of the entry `id` while the catalogue could not be
 * read again after it, until the catalogue is read: a form opened on that entry again starts
 * from it when the lists still show an older version.
 */
export function writtenEntry<Entry>(client: QueryClient, name: string, id: string): Entry | undefined {
  return client.getQueryData<Entry>(writtenEntryKey(name, id));
}

/** Keeps an entry a form saved under `name` wrote while the catalogue could not be read again; see writtenEntry. */
export function keepWritten<Entry extends { readonly id: string }>(
  client: QueryClient,
  name: string,
  entry: Entry,
): void {
  client.setQueryData(writtenEntryKey(name, entry.id), entry);
}

/**
 * After a catalogue save or removal that keeps what it wrote: reads the catalogue again as
 * `reloadCatalogue` does, and answers whether every part on screen was read.
 */
export function readCatalogueAgain(client: QueryClient): Promise<boolean> {
  return reloadCatalogue(client).then(
    () => true,
    () => false,
  );
}

/**
 * After a catalogue save, removal or import: reads the catalogue again as `reloadCatalogue`
 * does, so the next save starts from the saved version; rejects, saying that the save worked,
 * when one of the reads failed.
 */
export async function catalogueSaved(client: QueryClient): Promise<void> {
  await reloadCatalogue(client).catch((problem: unknown) => {
    throw dataError('translation.savedRefreshFailed', { kind: toDataError(problem).kind });
  });
}

// The rows of `load` with the administrator flag, which is read once and then taken from the store.
function withAdministrator<Rows extends object>(
  load: () => Promise<Rows>,
): Query<Rows & { isAdmin: boolean }>['queryFn'] {
  return async ({ client }) => {
    const [rows, isAdmin] = await Promise.all([load(), client.fetchQuery(administratorQuery)]);
    return { ...rows, isAdmin };
  };
}

// The administrator flag, read first, and the kept entries, which nothing reads from the server.
function isKeptApart(key: QueryKey): boolean {
  return key[1] === administratorKey[1] || key[1] === writtenKey[1];
}

// Where the entry `id` a form saved under `name` is kept; see writtenKey.
const writtenEntryKey = (name: string, id: string) => ['catalogue', 'written', name, id] as const;
