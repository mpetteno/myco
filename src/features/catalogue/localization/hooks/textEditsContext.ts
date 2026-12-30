/*
 * The edits a catalogue form keeps for the texts shown in the reader's language, provided to the
 * fields inside it. See docs/localization.md, "Editing catalogue translations".
 */

import { createContext } from 'react';

import type { TextEdits } from '@/features/catalogue/localization/utils/textEdits';

/** The edits of the form the fields are in; none outside a form that keeps them. */
export const TextEditsContext = createContext<TextEdits | undefined>(undefined);
