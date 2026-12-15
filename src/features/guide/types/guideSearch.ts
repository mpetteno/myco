/* The Help screen's text and its search, as its parts read them. */

import type { RefObject } from 'react';

import type { GuideTopic } from '@/features/guide/utils/guideContent.en';

/** The introduction of the Help screen in one language. */
export type GuideIntro = { description: string; workflow: readonly string[] };

/** A topic's id and its text. */
export type GuideEntry = [id: string, topic: GuideTopic];

/** The search text, the topics that match it and the index of those topics. */
export type GuideSearch = {
  query: string;
  /** The words searched for, without accents or punctuation. */
  terms: readonly string[];
  topics: readonly GuideEntry[];
  indexOpen: boolean;
  setIndexOpen: (open: boolean) => void;
  searchField: RefObject<HTMLInputElement | null>;
  readingPane: RefObject<HTMLDivElement | null>;
  updateSearch: (value: string) => void;
  /** Closes the index and moves the focus to the topic's heading. */
  jumpToTopic: (id: string) => void;
};
