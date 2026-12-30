/*
 * A garden the person asks to create. The list of gardens owns its save and the form fills it
 * in, so the list knows while it is being made.
 * See docs/saved-gardens.md, "Garden identity and draft layouts".
 */

import type { GardenDocument } from '@/domain/gardens/gardenDocument';

/** A garden to create: its document, and the id that a retry of the same form sends again. */
export type NewGarden = { readonly document: GardenDocument; readonly id: string };
