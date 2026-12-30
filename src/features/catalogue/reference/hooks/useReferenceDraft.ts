/*
 * The values of the reference form, and what is typed over the translations of its texts. The
 * draft is dirty while it differs from what was last loaded or saved.
 */

import { useState } from 'react';

import type { ReferenceField, ReferenceRow } from '@/domain/catalogue/referenceTables';
import { useTypedTexts } from '@/features/catalogue/localization/hooks/useTypedTexts';
import type { TypedTexts } from '@/features/catalogue/localization/hooks/useTypedTexts';
import { initialFormValues } from '@/features/catalogue/reference/utils/referenceFormValues';
import { sameData } from '@/shared/types/sameData';

export type ReferenceDraftOptions = {
  readonly fields: readonly ReferenceField[];
  /** The entry to edit. */
  readonly source?: ReferenceRow;
};

export type ReferenceDraft = {
  readonly values: Record<string, string>;
  readonly change: (field: ReferenceField, value: string) => void;
  readonly dirty: boolean;
  /** Takes the current values as the saved ones. */
  readonly markSaved: () => void;
} & TypedTexts;

/** The form's values, and whether they differ from the saved ones. */
export function useReferenceDraft({ fields, source }: ReferenceDraftOptions): ReferenceDraft {
  const [values, setValues] = useState<Record<string, string>>(() => initialFormValues(fields, source));
  const [original, setOriginal] = useState(values);
  const { texts, textEdits, textsWritten } = useTypedTexts();
  function change(field: ReferenceField, value: string): void {
    setValues((previous) => ({ ...previous, [field.key]: value }));
  }
  return {
    values,
    change,
    dirty: !!texts || !sameData(values, original),
    markSaved: () => setOriginal(values),
    texts,
    textEdits,
    textsWritten,
  };
}
