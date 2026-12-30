/*
 * Limits that fields of every kind of saved record share: how long a text may be
 * and the largest whole number the database keeps. The database refuses the same
 * values; tests/database/layout-document/limits.test.mjs holds the two together.
 * A text the app writes itself is cut to its limit here.
 */

/** Names of gardens, beds, areas, crops, cultivars, materials, mixtures and composters. */
export const MAX_NAME_LENGTH = 100;

/** The full name of a garden's place, as it is shown. */
export const MAX_PLACE_LENGTH = 1000;

/** Titles of activities and records. */
export const MAX_TITLE_LENGTH = 120;

/** Identifiers the app makes for areas, layers, pattern components and checklist items. */
export const MAX_ID_LENGTH = 128;

/** Notes on anything. */
export const MAX_NOTES_LENGTH = 2000;

/** The largest whole number an `integer` column holds. */
export const DATABASE_INTEGER_MAX = 2_147_483_647;

/** A text no longer than `length`: one that is longer is cut, and ends with "…" in the place of what went. */
export const cutToLength = (text: string, length: number): string =>
  text.length > length ? `${text.slice(0, length - 1)}…` : text;
