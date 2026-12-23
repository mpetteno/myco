/*
 * The crop editor's draft and the draft as loaded, changed by one named action at a time, so
 * every change of one event starts from the change before it. A saved draft becomes the loaded
 * one as it was written (writtenDraft); a reset goes back to the loaded one. Each action carries any
 * key it adds, so the same state and action always give the same next state. See docs/catalogues.md,
 * "Crops, cultivars and reference guidance".
 */

import { linkCropRelationship, removeCropRelationship } from './cropEditor';
import type { CropDraft, CropDraftState, EditorRow, RelationshipTable } from './cropEditor';
import { writtenDraft } from './writtenCrop';

/** A change of the draft, named by what the person did. */
export type CropDraftAction =
  | { readonly type: 'loaded'; readonly initialDraft: CropDraft }
  | { readonly type: 'saved' }
  // A press whose answer was lost was written: the draft now stands on what it wrote.
  | { readonly type: 'rebased'; readonly state: CropDraftState }
  | { readonly type: 'reset' }
  | { readonly type: 'changeDetail'; readonly key: string; readonly value: string }
  | { readonly type: 'changeRowValue'; readonly key: string; readonly field: string; readonly value: string }
  | { readonly type: 'changeRow'; readonly key: string; readonly values: Partial<EditorRow> }
  | {
      readonly type: 'linkRelationship';
      readonly table: RelationshipTable;
      readonly target: string;
      readonly relationship: string;
      /** The key of the row, when the link adds one. */
      readonly key: string;
    }
  | { readonly type: 'removeRelationship'; readonly key: string }
  | { readonly type: 'addCalendarActivity'; readonly key: string; readonly profileId: string }
  | { readonly type: 'removeRow'; readonly key: string };

/** The next state of the draft; none until a draft is loaded. */
export function cropDraftReducer(
  state: CropDraftState | undefined,
  action: CropDraftAction,
): CropDraftState | undefined {
  if (action.type === 'loaded')
    return { initialDraft: action.initialDraft, draft: structuredClone(action.initialDraft) };
  if (!state) return state;
  if (action.type === 'rebased') return action.state;
  const { initialDraft, draft } = state;
  const next = (changed: CropDraft): CropDraftState => ({ initialDraft, draft: changed });
  switch (action.type) {
    case 'saved': {
      const written = writtenDraft(state);
      return { initialDraft: written, draft: written };
    }
    case 'reset':
      return next(structuredClone(initialDraft));
    case 'changeDetail':
      return next({ ...draft, details: { ...draft.details, [action.key]: action.value } });
    case 'changeRowValue':
      return next(
        withRow(draft, action.key, (row) => ({ ...row, values: { ...row.values, [action.field]: action.value } })),
      );
    case 'changeRow':
      return next(withRow(draft, action.key, (row) => ({ ...row, ...action.values })));
    case 'linkRelationship':
      return next(linkCropRelationship(draft, initialDraft, action.table, action));
    case 'removeRelationship':
      return next(removeCropRelationship(draft, initialDraft, action.key));
    case 'addCalendarActivity':
      return next({ ...draft, rows: [...draft.rows, calendarActivity(action.key, action.profileId)] });
    case 'removeRow':
      return next(removedRow(draft, action.key));
  }
}

// `draft` with the row `key` replaced by what `change` makes of it.
function withRow(draft: CropDraft, key: string, change: (row: EditorRow) => EditorRow): CropDraft {
  return { ...draft, rows: draft.rows.map((row) => (row.key === key ? change(row) : row)) };
}

// A saved row stays, marked removed, until the save; a row the draft added goes.
function removedRow(draft: CropDraft, key: string): CropDraft {
  const row = draft.rows.find((item) => item.key === key);
  if (row?.original) return withRow(draft, key, (item) => ({ ...item, removed: true }));
  return { ...draft, rows: draft.rows.filter((item) => item.key !== key) };
}

// A new calendar activity: direct sowing from seed in the calendar profile given.
function calendarActivity(key: string, profileId: string): EditorRow {
  return {
    key,
    table: 'plant_calendar_entries',
    values: { calendar_profile_id: profileId, activity: 'direct_sowing', planting_method: 'seed', notes: '' },
    inherited: false,
    removed: false,
    windows: [],
  };
}
