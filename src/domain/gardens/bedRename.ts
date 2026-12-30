/*
 * A bed's new name, given in Actual state or in a draft and written wherever the bed still has the old one. The
 * database writes it in the records, the drafts and the planned work (`rename_garden_bed`); here
 * the documents a page holds open take it the same way. See docs/actual-state.md, "Rename a bed".
 */

import type { GardenDocument } from './gardenDocument';

/** The bed `bedId`, called `was`, takes the name `name`. */
export type BedRename = { readonly bedId: string; readonly was: string; readonly name: string };

/** The document with the new name, or the same document when it has no such bed or calls it something else. */
export function withBedRenamed<Document extends Pick<GardenDocument, 'beds'>>(
  document: Document,
  { bedId, was, name }: BedRename,
): Document {
  if (!document.beds.some((bed) => bed.id === bedId && bed.name === was)) return document;
  return { ...document, beds: document.beds.map((bed) => (bed.id === bedId ? { ...bed, name } : bed)) };
}
