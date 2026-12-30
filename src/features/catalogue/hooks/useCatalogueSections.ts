/*
 * Which section of the catalogue page is shown, and what moves it: a tab, the trail of plant
 * pages opened one from another, and Back along that trail. A section shown once stays mounted
 * with its search. One scroller serves every section, so the place of each list is kept here:
 * taken when its tab is left, when a plant page opens from it, and when a tab closes the entry a
 * panel has open by itself. See docs/catalogues.md, "Linked browsing".
 */

import { useRef, useState } from 'react';
import type { RefObject } from 'react';
import { flushSync } from 'react-dom';

import { plantSections } from '@/features/catalogue/hooks/catalogueBrowsingContext';
import type { CatalogueBrowsing, CatalogueTrail, ListQuery } from '@/features/catalogue/hooks/catalogueBrowsingContext';
import type { CatalogueSectionId } from '@/features/catalogue/utils/catalogueSections';
import { useLatest } from '@/shared/hooks/useLatest';
import type { PageBackAction } from '@/shared/navigation/pageBackContext';
import { useWorkspaceNavigation } from '@/shared/navigation/workspaceNavigationContext';

export type CatalogueSections = {
  /** The section shown. */
  readonly section: CatalogueSectionId;
  /** The sections shown so far, which stay mounted. */
  readonly visited: readonly CatalogueSectionId[];
  readonly browsing: CatalogueBrowsing;
  /** Starts every section afresh but `kept`, the one shown: after an import replaced the catalogue. */
  readonly restart: (kept: CatalogueSectionId) => void;
  /** For the element that scrolls the page. */
  readonly scroller: RefObject<HTMLDivElement | null>;
  /** For the heading of the section, which takes the focus when a tab shows its list. */
  readonly heading: RefObject<HTMLHeadingElement | null>;
};

/** The sections of the catalogue page; `entryBack` is the Back of the entry open in the section shown, if one is. */
export function useCatalogueSections(entryBack: PageBackAction | undefined): CatalogueSections {
  const navigation = useWorkspaceNavigation();
  const [section, setSection] = useState<CatalogueSectionId>('families');
  const [visited, setVisited] = useState<readonly CatalogueSectionId[]>(['families']);
  const [trail, setTrail] = useState<CatalogueTrail>();
  const [queries, setQueries] = useState<CatalogueBrowsing['queries']>({});
  const scroller = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const positions = useRef<Partial<Record<CatalogueSectionId, number>>>({});
  // What a leave reads once it runs: after a save, the page may no longer stand as when it was asked.
  const latest = useLatest({ section, trail, entryBack });

  function show(next: CatalogueSectionId) {
    setVisited((current) => (current.includes(next) ? current : [...current, next]));
    setSection(next);
  }
  // The trail's page, in the section that lists its kind.
  function showPage(next: CatalogueTrail) {
    setTrail(next);
    show(plantSections[next.page.target.kind]);
  }
  // An entry's Back asks first when its form has changes: it goes back along the trail as it stands then.
  function back() {
    const now = latest.current.trail;
    if (!now) return;
    const previous = now.earlier.at(-1);
    if (previous) return showPage({ ...now, earlier: now.earlier.slice(0, -1), page: previous });
    setTrail(undefined);
    now.onReturn();
    show(now.origin);
  }
  function showList(next: CatalogueSectionId, query?: ListQuery) {
    if (next === section && !entryBack && !query) return;
    navigation.requestLeave(() => {
      const now = latest.current;
      const leaving = next !== now.section;
      if (now.trail) setTrail(undefined);
      // The panel's own entry closes first, so the scroller is at its list's place when that is taken.
      else if (now.entryBack && leaving) flushSync(now.entryBack.onClick);
      else if (now.entryBack) now.entryBack.onClick();
      if (!now.trail && !leaving && !query) return;
      if (!now.trail && leaving) positions.current[now.section] = scroller.current?.scrollTop ?? 0;
      if (query) {
        setQueries((current) => ({ ...current, [next]: query }));
        positions.current[next] = 0;
      }
      show(next);
      requestAnimationFrame(() => {
        if (scroller.current) scroller.current.scrollTop = positions.current[next] ?? 0;
        heading.current?.focus({ preventScroll: true });
      });
    });
  }
  // Moves along the trail as it stands once the page may be left; with no trail left by then, nothing moves.
  function alongTrail(next: (trail: CatalogueTrail) => CatalogueTrail) {
    if (!trail) return;
    navigation.requestLeave(() => {
      const now = latest.current.trail;
      if (now) showPage(next(now));
    });
  }
  return {
    section,
    visited,
    browsing: {
      trail,
      open: (origin, page, onReturn) => {
        positions.current[origin] = scroller.current?.scrollTop ?? 0;
        showPage({ origin, earlier: [], page, onReturn });
      },
      follow: (page) => alongTrail((now) => ({ ...now, earlier: [...now.earlier, now.page], page })),
      step: (target) => alongTrail((now) => ({ ...now, page: { ...now.page, target } })),
      back,
      showList,
      queries,
      changeQuery: (changed, change) =>
        setQueries((current) => ({
          ...current,
          [changed]: { search: '', parentId: '', ...current[changed], ...change },
        })),
    },
    restart: (kept) => {
      setTrail(undefined);
      setVisited([kept]);
    },
    scroller,
    heading,
  };
}
