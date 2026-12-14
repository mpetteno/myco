/*
 * Catalogue text in the reader's language: which entries and fields can be translated, the same
 * list as the database's, and the text shown for a saved reference. A translation is used only
 * when it comes from the same source text or revision; otherwise the saved text stays.
 * See docs/localization.md, "Frontend display and saved plans".
 */

import type { PlanArea, SeedSelection } from '@/domain/layout/areaPlan';
import type { PlantSnapshot } from '@/domain/layout/plantingPlan';
import { plantedPatternComponents } from '@/domain/layout/rowPattern';
import type { Translator } from '@/shared/i18n/i18n';
import { english } from '@/shared/i18n/i18n';

import type { MulchType } from './mulchCatalogue';

export const catalogueEntities = [
  'plant_families',
  'plant_types',
  'plant_cultivars',
  'seed_mixtures',
  'mulch_types',
  'mulch_categories',
  'calendar_profiles',
  'plant_guidance',
  'plant_depths',
  'plant_calendar_entries',
  'companion_rules',
  'rotation_rules',
  'products',
  'product_categories',
] as const;

export type CatalogueEntity = (typeof catalogueEntities)[number];

export const contentLanguages = ['en', 'it'] as const;

export type ContentLanguage = (typeof contentLanguages)[number];

export type TranslatedFields = Record<string, string | null>;

export type CatalogueTranslation = {
  readonly entity: CatalogueEntity;
  readonly entry_id: string;
  readonly locale: ContentLanguage;
  readonly source_version: number;
  readonly version: number;
  readonly source_fields?: TranslatedFields;
  readonly fields: TranslatedFields;
};

export type TranslationEntry = {
  readonly entity: CatalogueEntity;
  readonly entry_id: string;
  readonly source_version: number;
  readonly source: TranslatedFields;
  readonly label: string;
  readonly context: Record<string, string | null>;
};

export type TranslationData = {
  readonly entries: readonly TranslationEntry[];
  readonly translations: readonly CatalogueTranslation[];
  readonly isAdmin: boolean;
};

export const emptyTranslations: TranslationData = { entries: [], translations: [], isAdmin: false };

type NamedEntry = { readonly id: string; readonly name: string; readonly version?: number };

/** Catalogue names in one language. Each falls back to the saved text when no translation applies to it. */
export type CatalogueText = {
  readonly field: (
    entity: CatalogueEntity,
    id: string,
    key: string,
    fallback: string,
    sourceVersion?: number,
  ) => string;
  readonly name: (entity: CatalogueEntity, entry: NamedEntry) => string;
  readonly plant: (
    saved: Pick<PlantSnapshot, 'id' | 'name' | 'typeVersion' | 'cultivarId' | 'cultivarName' | 'cultivarVersion'>,
  ) => string;
  /** `captured: false` for an entry read from the catalogue itself, which is always current. */
  readonly material: (saved: MulchType, options?: { readonly captured?: boolean }) => string;
  readonly seed: (selection: SeedSelection) => string;
  readonly area: (value: PlanArea, t?: Translator) => string;
  readonly productCategory: (entry: NamedEntry) => string;
};

export const translatableCatalogueFields: Record<CatalogueEntity, readonly string[]> = {
  plant_families: ['name', 'notes'],
  plant_types: ['name', 'notes'],
  plant_cultivars: ['name', 'notes'],
  seed_mixtures: ['name', 'notes'],
  mulch_types: ['name', 'notes'],
  mulch_categories: ['name', 'notes'],
  calendar_profiles: ['name', 'notes'],
  plant_guidance: ['watering_notes'],
  plant_depths: ['notes'],
  plant_calendar_entries: ['notes'],
  companion_rules: ['notes'],
  rotation_rules: ['notes'],
  products: ['name', 'notes'],
  product_categories: ['name'],
};

/**
 * The caller supplies the captured source revision for saved references. Never replace
 * their identity, geometry, recommendations, names or notes in the underlying object.
 */
export function catalogueText(data: TranslationData, locale: string): CatalogueText {
  const language = locale.toLowerCase().split('-')[0];
  const index = new Map(
    data.translations.filter((row) => row.locale === language).map((row) => [`${row.entity}:${row.entry_id}`, row]),
  );
  const field = (
    entity: CatalogueEntity,
    id: string,
    key: string,
    fallback: string,
    sourceVersion?: number,
  ): string => {
    const row = index.get(`${entity}:${id}`);
    if (!row) return fallback;
    const sameText = row.source_fields?.[key] === fallback;
    const sameRevision = sourceVersion !== undefined && Number(row.source_version) === Number(sourceVersion);
    // Captured source text also permits safe display across spacing-only revisions.
    // A renamed historical crop retains its captured label instead of a newer name.
    if (row.source_fields ? !sameText && !sameRevision : sourceVersion !== undefined && !sameRevision) return fallback;
    return row.fields[key] ?? fallback;
  };
  const name = (entity: CatalogueEntity, entry: { id: string; name: string; version?: number }) =>
    field(entity, entry.id, 'name', entry.name, entry.version);
  const plant = (
    saved: Pick<PlantSnapshot, 'id' | 'name' | 'typeVersion' | 'cultivarId' | 'cultivarName' | 'cultivarVersion'>,
  ) => {
    const cropName = field('plant_types', saved.id, 'name', saved.name, saved.typeVersion);
    return saved.cultivarId && saved.cultivarName
      ? `${cropName} · ${field('plant_cultivars', saved.cultivarId, 'name', saved.cultivarName, saved.cultivarVersion)}`
      : cropName;
  };
  const material = (saved: MulchType, { captured = true }: { captured?: boolean } = {}) => {
    if (saved.id.startsWith('living:')) {
      const cultivar = saved.cultivarId
        ? data.entries.find((row) => row.entity === 'plant_cultivars' && row.entry_id === saved.cultivarId)
        : undefined;
      const crop = data.entries.find((row) => row.entity === 'plant_types' && row.entry_id === saved.plantTypeId);
      // Derived living material IDs are never independent translated catalogue entries.
      const originalName = crop
        ? cultivar
          ? `${crop.source.name} · ${cultivar.source.name}`
          : crop.source.name
        : undefined;
      if (
        crop &&
        (!captured ||
          originalName === saved.name ||
          (cultivar ? Math.max(crop.source_version, cultivar.source_version) : crop.source_version) === saved.version)
      ) {
        const cropName = field('plant_types', crop.entry_id, 'name', crop.source.name ?? saved.name);
        return cultivar
          ? `${cropName} · ${field('plant_cultivars', cultivar.entry_id, 'name', cultivar.source.name ?? '')}`
          : cropName;
      }
      return saved.name;
    }
    return field('mulch_types', saved.id, 'name', saved.name, captured ? saved.version : undefined);
  };
  const seed = (selection: SeedSelection) =>
    selection.kind === 'crop'
      ? plant(selection.plant)
      : field('seed_mixtures', selection.mixture.id, 'name', selection.mixture.name, selection.mixture.version);
  const area = (value: PlanArea, t: Translator = english) => {
    if (value.kind === 'rows') {
      if (value.occupiedPlantPositions?.length === 0) return t('editor.unplanted');
      const names = plantedPatternComponents(
        value.pattern,
        value.pendingTransplantCropKeys,
        value.occupiedPlantPositions,
      ).map((entry) =>
        !entry.plant.id
          ? t('editor.chooseCrop')
          : entry.plant.cultivarId && entry.plant.cultivarName
            ? field(
                'plant_cultivars',
                entry.plant.cultivarId,
                'name',
                entry.plant.cultivarName,
                entry.plant.cultivarVersion,
              )
            : field('plant_types', entry.plant.id, 'name', entry.plant.name, entry.plant.typeVersion),
      );
      if (!names.length) return t('editor.unplanted');
      return value.pattern.kind === 'single'
        ? names[0]
        : `${t(value.pattern.kind === 'alternating' ? 'editor.alternatingRows' : 'editor.alternatingPlants')} · ${names.join(' → ')}`;
    }
    if (value.kind === 'broadcast' && value.sowing.kind === 'crop') {
      const saved = value.sowing.plant;
      return saved.cultivarId && saved.cultivarName
        ? field('plant_cultivars', saved.cultivarId, 'name', saved.cultivarName, saved.cultivarVersion)
        : field('plant_types', saved.id, 'name', saved.name, saved.typeVersion);
    }
    return value.kind === 'broadcast' ? seed(value.sowing) || t('editor.chooseMixture') : t('editor.unplanted');
  };
  const productCategory = (entry: { id: string; name: string; version?: number }) => name('product_categories', entry);
  return { field, name, plant, material, seed, area, productCategory };
}

export function isTranslatableCatalogueField(entity: string, field: string): entity is CatalogueEntity {
  return (
    Object.hasOwn(translatableCatalogueFields, entity) &&
    translatableCatalogueFields[entity as CatalogueEntity].includes(field)
  );
}
