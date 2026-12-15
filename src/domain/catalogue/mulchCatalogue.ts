/*
 * Mulch materials and their categories. A living mulch is a crop or variety that allows it,
 * offered as a material derived from the plant catalogue under an id that starts with "living:".
 * A default depth, in cm, belongs to bulk materials only.
 * See docs/mulch.md, "Categories and living mulch".
 */

import { MAX_NAME_LENGTH, MAX_NOTES_LENGTH } from '@/domain/fieldLimits';
import { english } from '@/shared/i18n/i18n';
import type { Translator } from '@/shared/i18n/i18n';

import type { Catalogue } from './catalogue';
import { effectiveCultivar } from './catalogue';

// A living mulch is named "crop · variety". Too long, the crop keeps up to this many characters
// of the name, "…" included, unless the variety leaves it more; the variety takes the rest.
const CROP_NAME_SHARE = 48;

const NAME_SEPARATOR = ' · ';

export type MulchEstimateMode = 'bulk' | 'sheet';

export type MulchEstimateSettings = { readonly estimateMode?: MulchEstimateMode; readonly defaultDepthCm?: number };

/** The role marks the one material the app itself places: the cuttings a green manure leaves behind. */
export type MulchRole = 'green_manure_cuttings';

export type MulchType = MulchEstimateSettings & {
  readonly id: string;
  readonly name: string;
  readonly notes: string;
  readonly version: number;
  readonly categoryId?: string | null;
  readonly categoryCode?: string;
  readonly plantTypeId?: string | null;
  readonly cultivarId?: string | null;
  readonly role?: MulchRole;
  readonly available?: boolean;
};

export type MulchDetails = MulchEstimateSettings &
  Pick<MulchType, 'name' | 'notes' | 'categoryId' | 'plantTypeId' | 'cultivarId'>;

export type MulchCatalogue = {
  readonly types: readonly MulchType[];
  readonly categories?: readonly MulchCategory[];
  readonly plants?: Catalogue;
  readonly isAdmin: boolean;
};

export type MulchCategory = {
  readonly id: string;
  readonly code: 'organic' | 'synthetic' | 'living';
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

export function validateMulchDetails(details: MulchDetails, t: Translator = english): string | null {
  if (!details.name.trim() || details.name.trim().length > MAX_NAME_LENGTH) return t('catalogue.invalidName');
  if (details.notes.length > MAX_NOTES_LENGTH) return t('catalogue.notesLimit');
  if (!validMulchEstimateSettings(details)) return t('mulch.invalidSettings');
  return null;
}

export function materialAvailable(
  material: MulchType,
  categories: readonly MulchCategory[],
  plants: Catalogue,
): boolean {
  if (categories.find((category) => category.id === material.categoryId)?.code !== 'living') return true;
  const crop = plants.plants.find((item) => item.id === material.plantTypeId);
  const cultivar = material.cultivarId
    ? plants.cultivars?.find((item) => item.id === material.cultivarId && item.plantTypeId === crop?.id)
    : undefined;
  return !!crop && (!material.cultivarId || !!cultivar) && !!effectiveCultivar(crop, cultivar).livingMulchEnabled;
}

export function snapshotMulchMaterial(material: MulchType): MulchType {
  const { available: _availability, ...snapshot } = material;
  return structuredClone(snapshot);
}

export function livingMulchTypes(plants: Catalogue, categories: readonly MulchCategory[]): MulchType[] {
  const category = categories.find((item) => item.code === 'living');
  if (!category) return [];
  const base = { notes: '', categoryId: category.id, categoryCode: 'living', available: true };
  const crops: MulchType[] = plants.plants
    .filter((crop) => crop.livingMulchEnabled)
    .map((crop) => ({
      ...base,
      id: `living:crop:${crop.id}`,
      name: crop.name,
      version: crop.version,
      plantTypeId: crop.id,
      cultivarId: null,
    }));
  const cultivars: MulchType[] = (plants.cultivars ?? []).flatMap((cultivar) => {
    const crop = plants.plants.find((item) => item.id === cultivar.plantTypeId);
    if (!crop || !effectiveCultivar(crop, cultivar).livingMulchEnabled) return [];
    const name = livingMulchName(crop.name, cultivar.name);
    return [
      {
        ...base,
        id: `living:cultivar:${cultivar.id}`,
        name,
        version: Math.max(crop.version, cultivar.version),
        plantTypeId: crop.id,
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
  const fit = (text: string, length: number) => (text.length <= length ? text : `${text.slice(0, length - 1)}…`);
  return `${fit(crop, cropLength)}${NAME_SEPARATOR}${fit(cultivar, room - cropLength)}`;
}
