/*
 * Searches the Help screen's topics: every word typed must appear in a topic's title, summary,
 * details or keywords, ignoring case and accents. Typing tells the screen, which scrolls the reading
 * back to the top, and on a wide screen opens the index.
 */

import { useState } from 'react';

import type { GuideEntry, GuideSearch } from '@/features/guide/types/guideSearch';
import type { GuideTopic } from '@/features/guide/utils/guideContent.en';
import { showTopic } from '@/features/guide/utils/showTopic';
import { usePhoneLayout } from '@/shared/hooks/usePhoneLayout';
import { searchText, searchWords } from '@/shared/i18n/searchText';

/** `onSearch` is called when the search text changes: the screen shows the top of what is found. */
export function useGuideSearch(guideTopics: Record<string, GuideTopic>, onSearch: () => void): GuideSearch {
  const phoneLayout = usePhoneLayout();
  const [query, setQuery] = useState('');
  const [indexOpen, setIndexOpen] = useState(false);
  const terms = searchWords(query);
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
    setIndexOpen(false);
    requestAnimationFrame(() => showTopic(id));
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
