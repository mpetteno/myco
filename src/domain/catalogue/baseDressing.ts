/*
 * What is spread to prepare the ground for a crop, per square metre: the materials the catalogue
 * offers, how much of each a crop asks for, and what goes with compost in the suggested mix. An
 * amount is the cultivar's own, else its crop's, else a share of the material's full dose by the
 * crop's feed level. The full doses and the shares are cautious figures from gardening guides and
 * product labels, which do not agree. See docs/activities.md, "Base dressing".
 */

import type { FeedLevel } from '@/domain/catalogue/referenceOptions';
import { GRAMS_PER_KG } from '@/shared/units/mass';

import { effectiveGuidance } from './cropGuidance';
import { amendmentKinds, validAmount } from './productCatalogue';
import type { AmendmentKind, Product, ProductCatalogue, ProductCategory, ProductUnit } from './productCatalogue';
import type { CareValues, ReferenceTablesWithCrops } from './referenceTables';

/** The kinds a preparation suggests; a soil amendment is planned by hand, as it corrects the soil and feeds no crop. */
export type DressingKind = Exclude<AmendmentKind, 'soil_amendment'>;

/** A material to spread: a category of the catalogue, or one of its products. */
export type AmendmentMaterial = {
  readonly key: string;
  readonly kind: AmendmentKind;
  readonly category: ProductCategory;
  readonly product?: Product;
  /** What it takes to feed a demanding crop with this alone, in grams per square metre; none when nobody says it. */
  readonly fullDose?: number;
};

/** A material a preparation can suggest. */
export type DressingMaterial = AmendmentMaterial & { readonly kind: DressingKind; readonly fullDose: number };

// A crop as the catalogue knows it.
type CatalogueCrop = { readonly id: string; readonly cultivarId?: string };

// The full doses of the kinds that have a usual one, in grams per square metre; a fertilizer's is on its label.
const usualFullDoses: Partial<Record<DressingKind, number>> = { compost: 4000, manure: 4000, pelleted_manure: 250 };

// How much of a full dose each feed level takes. None means that the material does not suit such crops.
const feedShares: Record<FeedLevel, Record<DressingKind, number>> = {
  low: { compost: 0.25, manure: 0, pelleted_manure: 0, fertilizer: 0 },
  medium: { compost: 0.625, manure: 0.75, pelleted_manure: 0.6, fertilizer: 0.6 },
  abundant: { compost: 1, manure: 1, pelleted_manure: 1, fertilizer: 1 },
};

// The care field that holds a crop's own amount of each kind, and its grams.
const careDoses = {
  base_compost_kg: { kind: 'compost', grams: GRAMS_PER_KG },
  base_manure_kg: { kind: 'manure', grams: GRAMS_PER_KG },
  base_pellets_g: { kind: 'pelleted_manure', grams: 1 },
} as const satisfies Partial<Record<keyof CareValues, { kind: DressingKind; grams: number }>>;

type CareDoseField = keyof typeof careDoses;

/** What an empty amount of a crop's care stands for, in the field's own unit; nothing for another field or no feed level. */
export function usualCareDose(key: string, level: FeedLevel | null | undefined): number | undefined {
  if (!level || !isCareDoseField(key)) return undefined;
  const { kind, grams } = careDoses[key];
  const full = usualFullDoses[kind];
  return full && (full * feedShares[level][kind]) / grams;
}

/** The materials of the catalogue that are spread on the ground, each category before its products. */
export function amendmentMaterials({ categories, products }: ProductCatalogue): AmendmentMaterial[] {
  return amendmentKinds.flatMap((kind) =>
    categories
      .filter((category) => category.preparation_kind === kind)
      .flatMap((category): AmendmentMaterial[] => [
        {
          key: category.id,
          kind,
          category,
          fullDose:
            inGrams(category.rate_amount, category.rate_unit) ??
            (kind === 'soil_amendment' ? undefined : usualFullDoses[kind]),
        },
        ...products
          .filter((product) => product.category_id === category.id && !product.archived)
          .map((product) => ({
            key: product.id,
            kind,
            category,
            product,
            fullDose: inGrams(product.rate_amount, product.rate_unit),
          })),
      ]),
  );
}

/** Whether a preparation can suggest a material: it feeds crops, and its dose is known. */
export const suggestsDose = (material: AmendmentMaterial): material is DressingMaterial =>
  material.kind !== 'soil_amendment' && material.fullDose !== undefined;

/** What a crop asks of a material, in grams per square metre: 0 when it does not suit the crop, nothing when unknown. */
export function cropDose(
  { kind, category, product, fullDose }: DressingMaterial,
  { id, cultivarId }: CatalogueCrop,
  references: ReferenceTablesWithCrops,
  rates: ProductCatalogue['rates'],
): number | undefined {
  const care = effectiveGuidance(references, id, cultivarId);
  const ownRates = rates.filter(
    (rate) => rate.crop_id === id && (product ? rate.product_id === product.id : rate.category_id === category.id),
  );
  const own =
    ownRates.find((rate) => cultivarId && rate.cultivar_id === cultivarId) ??
    ownRates.find((rate) => !rate.cultivar_id);
  const ownGrams = own && inGrams(own.rate_amount, own.rate_unit);
  if (ownGrams !== undefined) return ownGrams;
  const [field, dose] = Object.entries(careDoses).find(([, entry]) => entry.kind === kind) ?? [];
  const amount = field && isCareDoseField(field) ? care[field] : null;
  // An amount is of the plain material; a product of the kind has its own strength, but suits the same crops.
  if (dose && amount != null && (!product || !amount)) return amount * dose.grams;
  return care.organic_feed_level ? fullDose * feedShares[care.organic_feed_level][kind] : undefined;
}

const isCareDoseField = (key: string): key is CareDoseField => key in careDoses;

function inGrams(amount: number | null | undefined, unit: ProductUnit | null | undefined): number | undefined {
  if (unit !== 'g' && unit !== 'kg') return undefined;
  const grams = Number(amount) * (unit === 'kg' ? GRAMS_PER_KG : 1);
  return validAmount(grams) ? grams : undefined;
}
