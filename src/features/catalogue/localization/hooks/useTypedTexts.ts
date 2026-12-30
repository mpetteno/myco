/*
 * What is typed over the translations of one entry's fields, while its form is open.
 * See docs/localization.md, "Editing catalogue translations".
 */

import { useState } from 'react';

import { withText } from '@/features/catalogue/localization/utils/textEdits';
import type { RowTexts, TextEdits } from '@/features/catalogue/localization/utils/textEdits';

export type TypedTexts = {
  /** The texts typed over, by field; nothing when none is. */
  readonly texts: RowTexts | undefined;
  /** What the form's text fields read and change. */
  readonly textEdits: TextEdits;
  /** Drops what was typed, once its translations are written. */
  readonly textsWritten: () => void;
};

/** The typed texts of a form with one entry; `onEdit` is told of each change. */
export function useTypedTexts(onEdit?: () => void): TypedTexts {
  const [texts, setTexts] = useState<RowTexts>();
  return {
    texts,
    textEdits: {
      edited: (_, field) => texts?.[field],
      edit: (_, field, value) => {
        onEdit?.();
        setTexts((previous) => withText(previous, field, value));
      },
    },
    textsWritten: () => setTexts(undefined),
  };
}
