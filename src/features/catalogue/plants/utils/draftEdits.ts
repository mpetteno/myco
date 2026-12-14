/*
 * The changes the crop editor's fields make to its draft. Every change clears the saved message,
 * so "Saved" never describes a draft that has changed since.
 */

import type { Dispatch, SetStateAction } from 'react';

import type { CropDraftEdits } from '@/features/catalogue/plants/types/cropEditorScope';

import type { CropDraft, EditorRow } from './cropEditor';

/** The draft's change handlers, for a draft held in state. */
export function draftEdits(
  setDraft: Dispatch<SetStateAction<CropDraft | undefined>>,
  clearMessage: () => void,
): CropDraftEdits {
  function changeRow(key: string, values: Partial<EditorRow>) {
    clearMessage();
    setDraft(
      (current) =>
        current && { ...current, rows: current.rows.map((row) => (row.key === key ? { ...row, ...values } : row)) },
    );
  }
  return {
    changeDetails(key, value) {
      clearMessage();
      setDraft((current) => current && { ...current, details: { ...current.details, [key]: value } });
    },
    changeRow,
    valueChanged: (row, key, value) => changeRow(row.key, { values: { ...row.values, [key]: value } }),
    addCalendarActivity(profileId) {
      clearMessage();
      setDraft((current) => current && { ...current, rows: [...current.rows, calendarActivity(profileId)] });
    },
    remove(row) {
      if (row.original) changeRow(row.key, { removed: true });
      else setDraft((current) => current && { ...current, rows: current.rows.filter((item) => item.key !== row.key) });
    },
    replace(next) {
      clearMessage();
      setDraft(next);
    },
    clearMessage,
  };
}

// A new calendar activity: direct sowing from seed in the first calendar profile.
function calendarActivity(profileId: string): EditorRow {
  return {
    key: crypto.randomUUID(),
    table: 'plant_calendar_entries',
    values: { calendar_profile_id: profileId, activity: 'direct_sowing', planting_method: 'seed', notes: '' },
    inherited: false,
    removed: false,
    windows: [],
  };
}
