/*
 * The catalogue's queries: what each read is kept under in the store of loaded data, and the
 * call that makes it. The administrator flag is one query; every read that carries the flag takes
 * it from there, and the mulch materials and the reference catalogue take the plant catalogue
 * from its query, so neither is asked for twice. See docs/architecture.md, "Loaded data".
 */

import type { QueryClient } from '@tanstack/react-query';

import type { Catalogue } from '@/domain/catalogue/catalogue';
import type { TranslationData } from '@/domain/catalogue/catalogueTranslation';
import { livingMulchTypes } from '@/domain/catalogue/mulchCatalogue';
import type { MulchCatalogue } from '@/domain/catalogue/mulchCatalogue';
import type { GroundCatalogue } from '@/domain/catalogue/productCatalogue';
import type { ReferenceData } from '@/domain/catalogue/referenceModel';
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

export const seedMixturesKey = ['catalogue', 'seed-mixtures'] as const;

export const referenceKey = ['catalogue', 'reference'] as const;

const productsKey = ['catalogue', 'products'] as const;

const translationsKey = ['catalogue', 'translations'] as const;

/** Whether the signed-in person administers the catalogue. */
export const administratorQuery: Query<boolean> = { queryKey: administratorKey, queryFn: isCatalogueAdmin };

/** Families, crops, cultivars and companion rules. */
export const plantsQuery: Query<Catalogue> = { queryKey: plantsKey, queryFn: withAdministrator(loadCatalogue) };

export const seedMixturesQuery: Query<SeedMixture[]> = { queryKey: seedMixturesKey, queryFn: loadSeedMixtures };

/** The saved materials, then the plants of the plant catalogue that allow living mulch. */
export const mulchQuery: Query<MulchCatalogue> = {
  queryKey: mulchKey,
  queryFn: async ({ client }) => {
    const [stored, plants] = await Promise.all([loadMulchCatalogue(), client.fetchQuery(plantsQuery)]);
    return {
      types: [...stored.types, ...livingMulchTypes(plants, stored.categories)],
      categories: stored.categories,
      plants,
      isAdmin: plants.isAdmin,
    };
  },
};

/**
 * Care guidance, depths, rotation rules, planting calendars and mulch categories, with the plant
 * catalogue they describe, taken from its query so that its tables are read once.
 */
export const referenceQuery: Query<ReferenceData> = {
  queryKey: referenceKey,
  queryFn: async ({ client }) => {
    const [tables, plants] = await Promise.all([loadReferenceData(), client.fetchQuery(plantsQuery)]);
    return { ...tables, plants, isAdmin: plants.isAdmin };
  },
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

/**
 * Marks every catalogue read out of date and reads those on screen again. Resolves once they
 * were read; rejects with the failure of one that could not be read.
 */
export async function reloadCatalogue(client: QueryClient): Promise<void> {
  await client.invalidateQueries({ queryKey: catalogueKey, refetchType: 'none' });
  // The flag first: the reads that carry it take it from the store, so it is asked for once.
  await client.refetchQueries({ queryKey: administratorKey, type: 'active' }, { throwOnError: true });
  await client.refetchQueries(
    { queryKey: catalogueKey, type: 'active', predicate: (query) => query.queryKey[1] !== administratorKey[1] },
    { throwOnError: true },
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
