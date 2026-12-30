/*
 * Type tests for the care a crop is grown with: lines the type checker must refuse.
 * `npm run typecheck` reads this file, and fails on a `@ts-expect-error` under which nothing
 * is wrong.
 */

import { effectiveGuidance } from '@/domain/catalogue/cropGuidance';
import type { FeedLevel } from '@/domain/catalogue/referenceOptions';
import type { ReferenceTablesWithCrops } from '@/domain/catalogue/referenceTables';

declare const data: ReferenceTablesWithCrops;

const care = effectiveGuidance(data, 'crop', 'variety');

/** A care value is read with its own type, empty when unknown. */
export const feed: FeedLevel | null = care.organic_feed_level;

// A field the care does not have is refused.
// @ts-expect-error -- the care has no field 'organic_feed'
export const misspelt = care.organic_feed;

// The row that holds the care is not part of it.
// @ts-expect-error -- the care has no id
export const row = care.id;
