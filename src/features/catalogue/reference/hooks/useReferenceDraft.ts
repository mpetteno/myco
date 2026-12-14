/*
 * The values of the reference form and, for a calendar entry, its month windows. The draft is
 * dirty while it differs from what was last loaded or saved; choosing another crop clears the
 * chosen cultivar.
 */

import { useState } from 'react';

import type { MonthWindow } from '@/domain/catalogue/calendarMonths';
import type { Field, ReferenceData, ReferenceRow } from '@/domain/catalogue/referenceModel';
import { initialFormValues } from '@/features/catalogue/reference/utils/referenceFormValues';

export type ReferenceDraftOptions = {
  readonly fields: readonly Field[];
  readonly data: ReferenceData;
  /** The entry to edit, or one to start a new entry from. */
  readonly source?: ReferenceRow;
  readonly fixedValues: Record<string, string>;
};

export type ReferenceDraft = {
  readonly values: Record<string, string>;
  readonly change: (field: Field, value: string) => void;
  readonly windows: readonly MonthWindow[];
  readonly setWindows: (windows: readonly MonthWindow[]) => void;
  readonly dirty: boolean;
  /** Takes the current values as the saved ones. */
  readonly markSaved: () => void;
};

/** The form's values and windows, and whether they differ from the saved ones. */
export function useReferenceDraft({ fields, data, source, fixedValues }: ReferenceDraftOptions): ReferenceDraft {
  const [values, setValues] = useState<Record<string, string>>(() => initialFormValues(fields, fixedValues, source));
  const [windows, setWindows] = useState<readonly MonthWindow[]>(() =>
    data.calendar_windows
      .filter((row) => row.calendar_entry_id === source?.id)
      .map((row) => ({ start_month: Number(row.start_month), end_month: Number(row.end_month) })),
  );
  const [originalFields, setOriginalFields] = useState(() => JSON.stringify([values, windows]));
  function change(field: Field, value: string): void {
    setValues((previous) => ({
      ...previous,
      [field.key]: value,
      ...(field.key === 'plant_type_id' && 'cultivar_id' in previous ? { cultivar_id: '' } : {}),
    }));
  }
  return {
    values,
    change,
    windows,
    setWindows,
    dirty: JSON.stringify([values, windows]) !== originalFields,
    markSaved: () => setOriginalFields(JSON.stringify([values, windows])),
  };
}
