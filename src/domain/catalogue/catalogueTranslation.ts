/*
 * Catalogue text in the reader's language: which entries and fields can be translated, the same
 * list as the database's, and the text shown for a saved reference. A translation is used only
 * when it comes from the same source text or revision; otherwise the saved text stays.
 * See docs/localization.md, "Frontend display and saved plans".
 */

import type { PlanArea, SeedSelection } from '@/domain/layout/areaPlan';
import { nameWithFormat } from '@/domain/layout/cropSnapshot';
import type { CropSnapshot } from '@/domain/layout/cropSnapshot';
import { plantedPatternComponents } from '@/domain/layout/rowPattern';
import type { EntryName, Translator } from '@/shared/i18n/i18n';
import { english } from '@/shared/i18n/i18n';
import { isOneOf } from '@/shared/types/isOneOf';

import type { MulchType } from './mulchCatalogue';

export const catalogueEntities = [
  'plant_families',
  'crops',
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
  'care_rules',
  'products',
  'product_categories',
] as const;

export type CatalogueEntity = (typeof catalogueEntities)[number];

export const contentLanguages = ['en', 'it'] as const;

/** The message that names each content language. */
export const contentLanguageLabels = { en: 'translation.english', it: 'translation.italian' } as const;

export type ContentLanguage = (typeof contentLanguages)[number];

export type TranslatedFields = Readonly<Record<string, string | null>>;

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
  readonly context: Readonly<Record<string, string | null>>;
};

export type CatalogueTranslations = {
  readonly entries: readonly TranslationEntry[];
  readonly translations: readonly CatalogueTranslation[];
};

export const emptyTranslations: CatalogueTranslations = { entries: [], translations: [] };

/** A catalogue entry by id, with the source revision a saved reference captured. */
export type EntryRevision = { readonly id: string; readonly version?: number };

type NamedEntry = EntryRevision & { readonly name: string };

type SavedCrop = Pick<CropSnapshot, 'id' | 'name' | 'typeVersion' | 'cultivarId' | 'cultivarName' | 'cultivarVersion'>;

// A saved crop with the format one area plants it in.
type SavedCropWithFormat = SavedCrop & Pick<CropSnapshot, 'format'>;

type FieldText = CatalogueText['field'];

/** Catalogue names in one language. Each falls back to the saved text when no translation applies to it. */
export type CatalogueText = {
  readonly field: (entity: CatalogueEntity, entry: EntryRevision, key: string, fallback: string) => string;
  /** The translation shown in place of the saved text `saved`; nothing when the saved text itself is shown. */
  readonly translated: (
    entity: CatalogueEntity,
    entry: EntryRevision,
    key: string,
    saved: string,
  ) => string | undefined;
  readonly name: (entity: CatalogueEntity, entry: NamedEntry) => string;
  /** The name of an entry a message holds, for `messageText`. */
  readonly entry: (entry: EntryName) => string;
  readonly crop: (saved: SavedCrop) => string;
  /** The name of a crop's cultivar alone, for a list that names the crop once above its cultivars. */
  readonly cultivar: (saved: SavedCrop) => string | undefined;
  /**
   * A crop as one area plants it: its name and, after it, the format planted. Not for a list
   * that counts a crop across areas, where one name stands for every format.
   */
  readonly planting: (saved: SavedCropWithFormat) => string;
  /** `captured: false` for an entry read from the catalogue itself, which is always current. */
  readonly material: (saved: MulchType, options?: { readonly captured?: boolean }) => string;
  readonly seed: (selection: SeedSelection) => string;
  /** What one area is sown with: a seed mixture, or a crop with the format planted. */
  readonly sowing: (selection: SeedSelection) => string;
  /** What grows in an area: each crop, followed by its cultivar when one is chosen. */
  readonly area: (value: PlanArea, t?: Translator) => string;
  readonly productCategory: (entry: NamedEntry) => string;
};

const entryTextNames = ['name', 'notes'] as const;

/** The texts a named entry has. */
export type EntryTextName = (typeof entryTextNames)[number];

export const translatableCatalogueFields: Record<CatalogueEntity, readonly string[]> = {
  plant_families: ['name', 'notes'],
  crops: ['name', 'notes'],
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
  care_rules: ['name', 'notes', 'condition_notes', 'then_name'],
  products: ['name', 'notes'],
  product_categories: ['name'],
};

/**
 * The caller supplies the captured source revision for saved references. Never replace
 * their identity, geometry, recommendations, names or notes in the underlying object.
 */
export function catalogueText(translations: CatalogueTranslations, locale: string): CatalogueText {
  const language = locale.toLowerCase().split('-')[0];
  const index = new Map(
    translations.translations
      .filter((row) => row.locale === language)
      .map((row) => [entryKey(row.entity, row.entry_id), row]),
  );
  const translated: CatalogueText['translated'] = (entity, entry, key, saved) =>
    translatedField(index.get(entryKey(entity, entry.id)), key, saved, entry.version);
  const field: FieldText = (entity, entry, key, fallback) => translated(entity, entry, key, fallback) ?? fallback;
  const name = (entity: CatalogueEntity, entry: NamedEntry) =>
    field(entity, { id: entry.id, version: entry.version }, 'name', entry.name);
  const crop = (saved: SavedCrop) => plantName(field, saved);
  const cultivar = (saved: SavedCrop) => cultivarName(field, saved);
  const planting = (saved: SavedCropWithFormat) => nameWithFormat(crop(saved), saved);
  const material = (saved: MulchType, { captured = true }: { captured?: boolean } = {}) =>
    materialName(field, translations.entries, saved, captured);
  const seed = (selection: SeedSelection) =>
    selection.kind === 'crop'
      ? crop(selection.crop)
      : field(
          'seed_mixtures',
          { id: selection.mixture.id, version: selection.mixture.version },
          'name',
          selection.mixture.name,
        );
  const sowing = (selection: SeedSelection) => (selection.kind === 'crop' ? planting(selection.crop) : seed(selection));
  const area = (value: PlanArea, t: Translator = english) => areaName(value, field, seed, t);
  const productCategory = (entry: NamedEntry) => name('product_categories', entry);
  const entry = (saved: EntryName) =>
    isOneOf(catalogueEntities, saved.entity) ? name(saved.entity, saved) : saved.name;
  return { field, translated, name, entry, crop, cultivar, planting, material, seed, sowing, area, productCategory };
}

export function isTranslatableCatalogueField(entity: string | undefined, field: string): entity is CatalogueEntity {
  return isOneOf(catalogueEntities, entity) && translatableCatalogueFields[entity].includes(field);
}

// An entry of a catalogue table among the translations: its table and its id.
function entryKey(entity: string, entryId: string): string {
  return `${entity}:${entryId}`;
}

function translatedField(
  row: CatalogueTranslation | undefined,
  key: string,
  fallback: string,
  sourceVersion: number | undefined,
): string | undefined {
  if (!row) return undefined;
  const sameText = row.source_fields?.[key] === fallback;
  const sameRevision = sourceVersion !== undefined && Number(row.source_version) === Number(sourceVersion);
  // Captured source text also permits safe display across spacing-only revisions.
  // A renamed historical crop retains its captured label instead of a newer name.
  if (row.source_fields ? !sameText && !sameRevision : sourceVersion !== undefined && !sameRevision) return undefined;
  return row.fields[key] ?? undefined;
}

// The crop's name, followed by its cultivar's when one is chosen.
function plantName(field: FieldText, saved: SavedCrop): string {
  const cropName = field('crops', { id: saved.id, version: saved.typeVersion }, 'name', saved.name);
  const cultivar = cultivarName(field, saved);
  return cultivar ? `${cropName} · ${cultivar}` : cropName;
}

function cultivarName(field: FieldText, saved: SavedCrop): string | undefined {
  if (!saved.cultivarId || !saved.cultivarName) return undefined;
  return field('plant_cultivars', { id: saved.cultivarId, version: saved.cultivarVersion }, 'name', saved.cultivarName);
}

function materialName(
  field: FieldText,
  entries: readonly TranslationEntry[],
  saved: MulchType,
  captured: boolean,
): string {
  if (!saved.id.startsWith('living:'))
    return field('mulch_types', { id: saved.id, version: captured ? saved.version : undefined }, 'name', saved.name);
  const cultivar = saved.cultivarId
    ? entries.find((row) => row.entity === 'plant_cultivars' && row.entry_id === saved.cultivarId)
    : undefined;
  const crop = entries.find((row) => row.entity === 'crops' && row.entry_id === saved.cropId);
  // Derived living material IDs are never independent translated catalogue entries.
  if (!crop) return saved.name;
  const originalName = cultivar ? `${crop.source.name} · ${cultivar.source.name}` : crop.source.name;
  const sourceVersion = cultivar ? Math.max(crop.source_version, cultivar.source_version) : crop.source_version;
  if (captured && originalName !== saved.name && sourceVersion !== saved.version) return saved.name;
  const cropName = field('crops', { id: crop.entry_id }, 'name', crop.source.name ?? saved.name);
  return cultivar
    ? `${cropName} · ${field('plant_cultivars', { id: cultivar.entry_id }, 'name', cultivar.source.name ?? '')}`
    : cropName;
}

function areaName(
  value: PlanArea,
  field: FieldText,
  seed: (selection: SeedSelection) => string,
  t: Translator,
): string {
  if (value.kind === 'rows') return rowAreaName(value, field, t);
  if (value.kind === 'broadcast' && value.sowing.kind === 'crop') return plantName(field, value.sowing.crop);
  if (value.kind === 'broadcast') return seed(value.sowing) || t('editor.chooseMixture');
  // An area with nothing planned has only its own name to go by, when it has one.
  return value.name || t('editor.unplanted');
}

// The crops still in the ground, in pattern order, after the kind of pattern when there are several.
function rowAreaName(value: Extract<PlanArea, { kind: 'rows' }>, field: FieldText, t: Translator): string {
  if (value.occupiedPlantPositions?.length === 0) return t('editor.unplanted');
  const names = plantedPatternComponents(value.pattern, value.occupiedPlantPositions).map((entry) =>
    entry.crop.id ? plantName(field, entry.crop) : t('editor.chooseCrop'),
  );
  if (!names.length) return t('editor.unplanted');
  if (value.pattern.kind === 'single') return names[0];
  return `${t(value.pattern.kind === 'alternating' ? 'editor.alternatingRows' : 'editor.alternatingPlants')} · ${names.join(' → ')}`;
}
