/* The Help screen's text and its search, as its parts read them. */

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
  openIndex: () => void;
  closeIndex: () => void;
  /** Shows the index when it is hidden, and hides it when it shows. */
  toggleIndex: () => void;
  updateSearch: (value: string) => void;
  /** Closes the index and moves the focus to the topic's heading. */
  jumpToTopic: (id: string) => void;
};
