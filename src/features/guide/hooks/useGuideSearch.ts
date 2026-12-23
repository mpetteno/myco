/*
 * Searches the Help screen's topics: every word typed must appear in a topic's title, summary,
 * details or keywords, ignoring case and accents. Typing tells the screen, which scrolls the reading
 * back to the top, and on a wide screen opens the index.
 */

import { useState } from 'react';

import type { GuideEntry, GuideSearch } from '@/features/guide/types/guideSearch';
import type { GuideTopic } from '@/features/guide/utils/guideContent.en';

/** `onSearch` is called when the search text changes: the screen shows the top of what is found. */
export function useGuideSearch(
  guideTopics: Record<string, GuideTopic>,
  phoneLayout: boolean,
  onSearch: () => void,
): GuideSearch {
  const [query, setQuery] = useState('');
  const [indexOpen, setIndexOpen] = useState(false);
  const terms = searchText(query).split(' ').filter(Boolean);
  const topics: GuideEntry[] = Object.entries(guideTopics).filter(([, topic]) => {
    if (!terms.length) return true;
    const text = searchText([topic.title, topic.summary, ...topic.details, topic.keywords].join(' '));
    return terms.every((term) => text.includes(term));
  });

  function updateSearch(value: string) {
    setQuery(value);
    if (!phoneLayout && value.trim()) setIndexOpen(true);
    onSearch();
  }

  function jumpToTopic(id: string) {
    const heading = document.getElementById(`guide-topic-${id}`);
    setIndexOpen(false);
    requestAnimationFrame(() => {
      heading?.focus({ preventScroll: true });
      heading?.scrollIntoView?.({ block: 'start' });
    });
  }

  return {
    query,
    terms,
    topics,
    indexOpen,
    openIndex: () => setIndexOpen(true),
    closeIndex: () => setIndexOpen(false),
    toggleIndex: () => setIndexOpen((open) => !open),
    updateSearch,
    jumpToTopic,
  };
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
