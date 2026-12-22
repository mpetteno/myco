/*
 * The two lists of the Advice sidebar, in the order shown, each with the message that names it,
 * and the ids of the sidebar and of the button that opens it. See docs/suggestions.md.
 */

import type { TranslationKey } from '@/shared/i18n/i18n';

/** The id of the garden toolbar's Advice button. */
export const gardenAdviceButton = 'garden-advice-button';

/** The id of the Advice sidebar the button opens. */
export const gardenAdvicePanel = 'garden-advice';

/** The two lists the advice panel can show. */
export const adviceViews = ['upcoming', 'cropIdeas'] as const;
export type AdviceView = (typeof adviceViews)[number];

export const adviceViewLabels = {
  upcoming: 'planning.upcoming',
  cropIdeas: 'planning.cropIdeas',
} as const satisfies Record<AdviceView, TranslationKey>;
