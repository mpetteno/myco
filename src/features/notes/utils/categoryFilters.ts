/*
 * What the category filter of the notes list offers. See docs/saved-gardens.md, "Garden Notes".
 */

import { noteCategories } from '@/domain/notes/notes';

/** Every note first, then the notes without a category, then each category. */
export const categoryFilters = ['', 'uncategorized', ...noteCategories] as const;

/** The category filter of the notes list: a category, notes without one, or all. */
export type CategoryFilter = (typeof categoryFilters)[number];
