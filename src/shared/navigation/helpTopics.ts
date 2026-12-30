/* The Help topics a screen may ask for: Help opens on that topic, and on its top from any other screen. */

const helpTopics = ['activities', 'calendar', 'catalogue', 'observations'] as const;

/** A topic of the guide (features/guide/utils/guideContent.en.ts), by its id. */
export type HelpTopic = (typeof helpTopics)[number];
