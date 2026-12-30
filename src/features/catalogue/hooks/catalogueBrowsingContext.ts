/*
 * What the sections of the catalogue page share of its browsing: the trail of plant pages opened
 * one from another, which decides the section shown, and what a list is searched and filtered
 * by. useCatalogueBrowsing.ts holds it and CatalogueContent.tsx provides it. A panel drawn
 * outside the catalogue page, as the calendars of the seasonal guidance, has no trail and keeps
 * its own search. See docs/catalogues.md, "Linked browsing".
 */

import { createContext, useContext, useState } from 'react';

import type { PlantDetailTarget, PlantPage } from '@/features/catalogue/plants/types/plantDetail';
import type { CatalogueSectionId } from '@/features/catalogue/utils/catalogueSections';

/** The section that lists each kind of plant page, which is shown while the page is. */
export const plantSections = {
  family: 'families',
  crop: 'plants',
  cultivar: 'plant_cultivars',
} as const satisfies Record<PlantDetailTarget['kind'], CatalogueSectionId>;

const everything: ListQuery = { search: '', parentId: '' };

/** The plant pages opened one from another, from the list they started at to the one shown. */
export type CatalogueTrail = {
  /** The section whose list the first page was opened from: Back from that page shows it. */
  readonly origin: CatalogueSectionId;
  /** The pages Back goes through, the last one first to return. */
  readonly earlier: readonly PlantPage[];
  /** The page shown. */
  readonly page: PlantPage;
  /** Brings the origin's list back as it was: its scroll, and the focus on the entry opened. */
  readonly onReturn: () => void;
};

/** What a list is narrowed by: the search typed, and the family of its crops or the crop of its cultivars ('' for all). */
export type ListQuery = { readonly search: string; readonly parentId: string };

export type CatalogueBrowsing = {
  readonly trail: CatalogueTrail | undefined;
  /** Opens a plant page from the list of `origin`. */
  readonly open: (origin: CatalogueSectionId, page: PlantPage, onReturn: () => void) => void;
  /** Opens a page from a link of the page shown: Back returns to that one. */
  readonly follow: (page: PlantPage) => void;
  /** Shows another entry of the page's sequence in its place: Back does not return to the one left. */
  readonly step: (target: PlantDetailTarget) => void;
  /** Shows the page before, or the list the trail started from. */
  readonly back: () => void;
  /** Shows the list of a section and closes the entry that is open; with `query`, narrowed by it, from its top. */
  readonly showList: (section: CatalogueSectionId, query?: ListQuery) => void;
  readonly queries: Partial<Record<CatalogueSectionId, ListQuery>>;
  readonly changeQuery: (section: CatalogueSectionId, change: Partial<ListQuery>) => void;
};

export const CatalogueBrowsingContext = createContext<CatalogueBrowsing | null>(null);

/** The browsing of the catalogue page. A plant page drawn outside it fails at once. */
export function useCatalogueBrowsing(): CatalogueBrowsing {
  const browsing = useContext(CatalogueBrowsingContext);
  if (!browsing) throw new Error('A plant page is drawn outside the catalogue page');
  return browsing;
}

/**
 * The plant page a section shows, if the trail's page is one of its entries, and the way to open
 * one from its list. Without a section, or outside the catalogue page, there is none.
 */
export function usePlantPages(section: CatalogueSectionId | undefined): {
  readonly page: PlantPage | undefined;
  readonly open: (page: PlantPage, onReturn: () => void) => void;
} {
  const browsing = useContext(CatalogueBrowsingContext);
  const page = browsing?.trail?.page;
  return {
    page: page && section === plantSections[page.target.kind] ? page : undefined,
    open: (opened, onReturn) => {
      if (section) browsing?.open(section, opened, onReturn);
    },
  };
}

/**
 * What the list of a section is narrowed by, and the way to change it. The catalogue page keeps
 * it, so a link on another section can set it; without a section, or outside that page, the list
 * keeps its own.
 */
export function useListQuery(
  section: CatalogueSectionId | undefined,
): readonly [ListQuery, (change: Partial<ListQuery>) => void] {
  const browsing = useContext(CatalogueBrowsingContext);
  const [own, setOwn] = useState(everything);
  if (!browsing || !section) return [own, (change) => setOwn({ ...own, ...change })];
  return [browsing.queries[section] ?? everything, (change) => browsing.changeQuery(section, change)];
}
