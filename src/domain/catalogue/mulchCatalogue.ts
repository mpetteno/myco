/*
 * Mulch materials and their categories. A living mulch is a crop or cultivar that allows it,
 * offered as a material derived from the plant catalogue under an id that starts with "living:".
 * A default depth, in cm, belongs to bulk materials only. A material's look is the catalogue's
 * alone: the copy a layer keeps of its material has none, and a drawing and an estimate ask the
 * catalogue. See docs/mulch.md, "Categories and living mulch" and "The colour of an area".
 */

import { cutToLength, MAX_NAME_LENGTH, MAX_NOTES_LENGTH } from '@/domain/fieldLimits';
import type { Message, TranslationKey } from '@/shared/i18n/i18n';

import type { PlantCatalogue } from './catalogue';
import { effectiveCrop } from './catalogue';
import type { MulchCategoryCode } from './referenceOptions';

// A living mulch is named "crop · cultivar". Too long, the crop keeps up to this many characters
// of the name, "…" included, unless the cultivar leaves it more; the cultivar takes the rest.
const CROP_NAME_SHARE = 48;

const NAME_SEPARATOR = ' · ';

/** How a mulch is measured: by depth, or by the sheet. */
export const mulchEstimateModes = ['bulk', 'sheet'] as const;

export type MulchEstimateMode = (typeof mulchEstimateModes)[number];

export type MulchEstimateSettings = { readonly estimateMode?: MulchEstimateMode; readonly defaultDepthCm?: number };

/**
 * The material a built-in workflow uses: cutting a green manure leaves its cuttings on the bed, and bed
 * preparation counts compost as organic cover.
 */
export const mulchRoles = ['green_manure_cuttings', 'compost'] as const;

export type MulchRole = (typeof mulchRoles)[number];

/**
 * What a material looks like on the ground, which the drawings have a colour for and the
 * estimates a starter weight. `other` is a material they have none for, and what a new material
 * starts as.
 */
export const mulchLooks = [
  'straw',
  'hay',
  'leaves',
  'bark',
  'cardboard',
  'compost',
  'grass',
  'fabric',
  'other',
] as const;

export type MulchLook = (typeof mulchLooks)[number];

/** The message that names each look. */
export const mulchLookLabels = {
  straw: 'mulch.look.straw',
  hay: 'mulch.look.hay',
  leaves: 'mulch.look.leaves',
  bark: 'mulch.look.bark',
  cardboard: 'mulch.look.cardboard',
  compost: 'mulch.look.compost',
  grass: 'mulch.look.grass',
  fabric: 'mulch.look.fabric',
  other: 'mulch.look.other',
} as const satisfies Record<MulchLook, TranslationKey>;

/** The look the catalogue gives each of its materials now, by the material's id. */
export type MaterialLooks = ReadonlyMap<string, MulchLook>;

export type MulchType = MulchEstimateSettings & {
  readonly id: string;
  readonly name: string;
  readonly notes: string;
  readonly version: number;
  readonly categoryId?: string | null;
  readonly categoryCode?: string;
  readonly cropId?: string | null;
  readonly cultivarId?: string | null;
  readonly role?: MulchRole;
  /** In the catalogue only: a layer's copy of its material has none (`snapshotMulchMaterial`). */
  readonly look?: MulchLook;
};

/** A material an administrator saves: never living mulch, which is chosen as a plant. */
export type MulchDetails = MulchEstimateSettings &
  Pick<MulchType, 'name' | 'notes'> & { readonly categoryId: string; readonly look: MulchLook };

/** The mulch tables as stored: the saved materials, and the categories. */
export type StoredMulch = {
  readonly types: readonly MulchType[];
  readonly categories: readonly MulchCategory[];
};

/** The materials a screen offers: the stored ones, then the plants that allow living mulch. */
export type MulchCatalogue = {
  readonly types: readonly MulchType[];
  readonly categories?: readonly MulchCategory[];
  readonly plantCatalogue?: PlantCatalogue;
};

export type MulchCategory = {
  readonly id: string;
  readonly code: MulchCategoryCode;
  readonly name: string;
  readonly notes: string;
  readonly version: number;
};

export function validMulchMeasurement(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 && value <= Number.MAX_SAFE_INTEGER;
}

export function validMulchEstimateSettings({ estimateMode, defaultDepthCm }: MulchEstimateSettings): boolean {
  return (
    (estimateMode === undefined || estimateMode === 'bulk' || estimateMode === 'sheet') &&
    (defaultDepthCm === undefined || (estimateMode === 'bulk' && validMulchMeasurement(defaultDepthCm)))
  );
}

export function validateMulchDetails(details: MulchDetails): Message | null {
  if (!details.name.trim() || details.name.trim().length > MAX_NAME_LENGTH) return { key: 'catalogue.invalidName' };
  if (details.notes.length > MAX_NOTES_LENGTH) return { key: 'catalogue.notesLimit' };
  if (!validMulchEstimateSettings(details)) return { key: 'mulch.invalidSettings' };
  return null;
}

/** The copy of a material a layer keeps: everything but its look, which stays the catalogue's. */
export function snapshotMulchMaterial(material: MulchType): MulchType {
  const { look: _look, ...copied } = material;
  return structuredClone(copied);
}

/** The looks of the catalogue's saved materials; one without a look has none here. */
export function materialLooks({ types }: Pick<StoredMulch, 'types'>): MaterialLooks {
  return new Map(types.flatMap(({ id, look }) => (look ? [[id, look] as const] : [])));
}

/**
 * Whether its look says what a material is like on the ground. A living mulch, the cuttings of a
 * green manure and compost are known by what they are, whatever their look: the drawings and the
 * starter weights read no look for them, and the catalogue offers none to choose.
 */
export function knownByLook(material: MulchType): boolean {
  return material.role === undefined && !isLivingMulch(material);
}

export function livingMulchTypes(plantCatalogue: PlantCatalogue, categories: readonly MulchCategory[]): MulchType[] {
  const category = categories.find((item) => item.code === 'living');
  if (!category) return [];
  const base = { notes: '', categoryId: category.id, categoryCode: 'living' };
  const crops: MulchType[] = plantCatalogue.crops
    .filter((crop) => crop.livingMulchEnabled)
    .map((crop) => ({
      ...base,
      id: `living:crop:${crop.id}`,
      name: crop.name,
      version: crop.version,
      cropId: crop.id,
      cultivarId: null,
    }));
  const cultivars: MulchType[] = (plantCatalogue.cultivars ?? []).flatMap((cultivar) => {
    const crop = plantCatalogue.crops.find((item) => item.id === cultivar.cropId);
    if (!crop || !effectiveCrop(crop, cultivar).livingMulchEnabled) return [];
    const name = livingMulchName(crop.name, cultivar.name);
    return [
      {
        ...base,
        id: `living:cultivar:${cultivar.id}`,
        name,
        version: Math.max(crop.version, cultivar.version),
        cropId: crop.id,
        cultivarId: cultivar.id,
      },
    ];
  });
  return [...crops, ...cultivars].sort((a, b) => a.name.localeCompare(b.name));
}

export function isLivingMulch(material: MulchType, categories: readonly MulchCategory[] = []): boolean {
  return (
    material.categoryCode === 'living' ||
    material.id.startsWith('living:') ||
    categories.some((category) => category.id === material.categoryId && category.code === 'living')
  );
}

// Cuts only the part that is too long, so only a cut part ends with "…".
function livingMulchName(crop: string, cultivar: string): string {
  const room = MAX_NAME_LENGTH - NAME_SEPARATOR.length;
  const cropLength = crop.length <= CROP_NAME_SHARE ? crop.length : Math.max(CROP_NAME_SHARE, room - cultivar.length);
  return `${cutToLength(crop, cropLength)}${NAME_SEPARATOR}${cutToLength(cultivar, room - cropLength)}`;
}
