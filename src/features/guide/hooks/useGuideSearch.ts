/*
 * Searches the Help screen's topics: every word typed must appear in a topic's title, summary,
 * details or keywords, ignoring case and accents. Typing scrolls the reading back to the top (the
 * pane on a wide screen, the sheet body on a phone) and, on a wide screen, opens the index.
 */

import { useRef, useState } from 'react';

import type { GuideEntry, GuideSearch } from '@/features/guide/types/guideSearch';
import type { GuideTopic } from '@/features/guide/utils/guideContent.en';

export function useGuideSearch(guideTopics: Record<string, GuideTopic>, phone: boolean): GuideSearch {
  const [query, setQuery] = useState('');
  const [indexOpen, setIndexOpen] = useState(false);
  const searchField = useRef<HTMLInputElement>(null);
  const readingPane = useRef<HTMLDivElement>(null);
  const terms = searchText(query).split(' ').filter(Boolean);
  const topics: GuideEntry[] = Object.entries(guideTopics).filter(([, topic]) => {
    if (!terms.length) return true;
    const text = searchText([topic.title, topic.summary, ...topic.details, topic.keywords].join(' '));
    return terms.every((term) => text.includes(term));
  });

  function updateSearch(value: string) {
    setQuery(value);
    if (!phone && value.trim()) setIndexOpen(true);
    // On a phone the reading pane grows with its text and the sheet body around it scrolls; the search starts
    // from the pane's parent, because the pane carries the same mark itself.
    const pane = phone
      ? readingPane.current?.parentElement?.closest('[data-phone-overlay] [data-page-scroll]')
      : readingPane.current;
    if (pane) pane.scrollTop = 0;
  }

  function jumpToTopic(id: string) {
    const heading = document.getElementById(`guide-topic-${id}`);
    setIndexOpen(false);
    requestAnimationFrame(() => {
      heading?.focus({ preventScroll: true });
      heading?.scrollIntoView?.({ block: 'start' });
    });
  }

  return { query, terms, topics, indexOpen, setIndexOpen, searchField, readingPane, updateSearch, jumpToTopic };
}

// Lower case, without accents, with every run of other characters than letters and digits as one space.
function searchText(value: string) {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}
