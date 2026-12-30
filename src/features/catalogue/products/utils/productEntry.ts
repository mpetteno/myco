/* An entry of the ground work catalogue: a product or a product category. */

import type { Product, ProductCategory } from '@/domain/catalogue/productCatalogue';

const productSections = ['products', 'product_categories'] as const;
export type ProductSection = (typeof productSections)[number];

export type ProductEntry = Product | ProductCategory;

export function isProduct(entry: ProductEntry): entry is Product {
  return 'category_id' in entry;
}
