/* An entry of the ground work catalogue: a product or a product category. */

import type { Product, ProductCategory } from '@/domain/catalogue/productCatalogue';

export type GroundSection = 'products' | 'product_categories';

export type GroundEntry = Product | ProductCategory;

export function isProduct(entry: GroundEntry): entry is Product {
  return 'category_id' in entry;
}
