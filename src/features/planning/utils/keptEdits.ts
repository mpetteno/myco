/*
 * What the person typed in a plan draft, taken from the plan before it is read again and put
 * on top of the rows read. A row is found by its proposal, or by its id when it was added by
 * hand, and takes only the fields typed here, so what someone else changed in the others is
 * shown. A row not saved yet comes along while its place exists. A row that is gone does not
 * come back: neither the row of a proposal the review no longer has, nor one saved with the
 * draft that someone else scheduled or removed. useDraftRefresh.ts takes the edits,
 * usePlanModel.ts opens with them.
 */

import { draftRowKey, manualDraftActivities, savedRow, storedRow } from '@/domain/activities/draftActivities';
import type { DraftActivity, SavedDraftActivity } from '@/domain/activities/draftActivities';
import type { DraftSource } from '@/domain/activities/drafts';
import type { TypedSowing } from '@/features/seedbed/types/typedSowing';
import { sameData } from '@/shared/types/sameData';

type RowFields = Omit<SavedDraftActivity, 'id' | 'activityKey'>;

// A row typed in, with the fields that changed; `unsaved` when it was added by hand and the draft has no such row yet.
type RowEdit = { readonly row: SavedDraftActivity; readonly fields: Partial<RowFields>; readonly unsaved: boolean };

/** What was typed in a plan: the rows it changed, each with the fields that changed, and the activity the plan was opened for. */
export type TypedPlan = {
  readonly edits: readonly RowEdit[];
  readonly activityFocus: string | undefined;
  /** The sowing whose dialog was open. */
  readonly sowing?: TypedSowing;
};

/** The rows of a plan and what they are compared with. */
export type EditedPlan = {
  readonly rows: readonly DraftActivity[];
  /** The rows as last saved or rebuilt, which those of a proposal are compared with. */
  readonly savedRows: readonly DraftActivity[];
  /** The rows added by hand as the draft has them, which those are compared with. */
  readonly storedManualRows: readonly DraftActivity[];
  readonly activityFocus: string | undefined;
};

/** What was typed in a plan since it was saved. With edits outside the activity it was opened for, every activity is shown. */
export function typedPlan({ rows, savedRows, storedManualRows, activityFocus }: EditedPlan): TypedPlan {
  const byId = (saved: readonly DraftActivity[]) => new Map(saved.map((row) => [row.id, storedRow(savedRow(row))]));
  const [saved, stored] = [byId(savedRows), byId(storedManualRows)];
  const edits = rows.flatMap((edited): RowEdit[] => {
    const row = storedRow(savedRow(edited));
    const before = (edited.proposal ? saved : stored).get(row.id);
    const fields = typedFields(row, before);
    return Object.keys(fields).length ? [{ row, fields, unsaved: !edited.proposal && !before }] : [];
  });
  const inFocus = edits.every(({ row }) => row.activityKey === activityFocus);
  return { edits, activityFocus: inFocus ? activityFocus : undefined };
}

/** The rows a plan opens with, `rows` as read, with what was typed in them and the rows added by hand. */
export function withTypedEdits(rows: readonly DraftActivity[], typed: TypedPlan, source: DraftSource): DraftActivity[] {
  const fieldsByKey = new Map(typed.edits.map(({ row, fields }) => [draftRowKey(row), fields]));
  const read = new Set(rows.map((row) => draftRowKey(savedRow(row))));
  const added = typed.edits.flatMap(({ row, unsaved }) => (unsaved && !read.has(draftRowKey(row)) ? [row] : []));
  return [
    ...rows.flatMap((row) => {
      const fields = fieldsByKey.get(draftRowKey(savedRow(row)));
      return fields ? withFields(row, fields, source) : [row];
    }),
    ...manualDraftActivities(added, source),
  ];
}

// A row added by hand is made anew from its fields, as another kind or place changes its seedbed.
function withFields(row: DraftActivity, fields: Partial<RowFields>, source: DraftSource): DraftActivity[] {
  if (!row.proposal) {
    const rows = manualDraftActivities([{ ...savedRow(row), ...fields }], source);
    return rows.length ? rows : [row];
  }
  const { sowingLines, ...typed } = fields;
  return [{ ...row, ...typed, ...(sowingLines ? { seedbedLines: sowingLines } : {}) }];
}

// The fields of `row` that differ from the saved row: all of them for a row added since.
function typedFields(
  { id: _id, activityKey: _key, ...row }: SavedDraftActivity,
  before: SavedDraftActivity | undefined,
): Partial<RowFields> {
  if (!before) return row;
  const { id: _savedId, activityKey: _savedKey, ...saved } = before;
  return differing(row, saved);
}

function differing<Fields extends object>(row: Fields, saved: Fields): Partial<Fields> {
  const fields: Partial<Fields> = { ...row };
  for (const field in row) if (sameData(row[field], saved[field])) delete fields[field];
  return fields;
}
