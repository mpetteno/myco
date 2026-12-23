/*
 * The sections of the catalogue page, in their groups and in the order the page shows them.
 * A group or a section marked admin is shown only to catalogue administrators.
 */

import type { TranslationKey } from '@/shared/i18n/i18n';

/** The groups of the catalogue page, each with its sections. */
export const catalogueGroups = [
  {
    label: 'catalogue.plants',
    sections: [
      { id: 'families', label: 'catalogue.families' },
      { id: 'plants', label: 'catalogue.crops' },
      { id: 'plant_cultivars', label: 'catalogue.label.cultivars' },
      { id: 'seed_mixtures', label: 'catalogue.seedMixtures' },
    ],
  },
  {
    label: 'catalogue.mulch',
    sections: [
      { id: 'materials', label: 'catalogue.materials' },
      { id: 'mulch_categories', label: 'catalogue.label.mulch_categories', admin: true },
    ],
  },
  {
    label: 'product.products',
    sections: [
      { id: 'products', label: 'product.products' },
      { id: 'product_categories', label: 'product.categories', admin: true },
    ],
  },
  { label: 'catalogueTransfer.group', admin: true, sections: [{ id: 'transfer', label: 'catalogueTransfer.section' }] },
] as const;

/** A section of the catalogue page. */
export type CatalogueSectionId = (typeof catalogueGroups)[number]['sections'][number]['id'];

/** Every section of the catalogue page, in the order of the groups. */
export const catalogueSectionIds = catalogueGroups.flatMap((group) => group.sections.map((section) => section.id));

/** A group of the catalogue page. */
export type CatalogueGroup = (typeof catalogueGroups)[number];

/** The message that names a section, and the group the section is in. */
export function catalogueSection(id: CatalogueSectionId): {
  readonly label: TranslationKey;
  readonly group: CatalogueGroup;
} {
  for (const group of catalogueGroups)
    for (const section of group.sections) if (section.id === id) return { label: section.label, group };
  throw new Error(`The catalogue has no section ${id}.`);
}
