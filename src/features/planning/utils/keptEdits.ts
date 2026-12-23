/*
 * What the person typed in a plan draft, taken from the plan before it is read again and put
 * on top of the rows read. A row is found by its proposal, or by its id when it was added by
 * hand, and takes only the fields typed here, so what someone else changed in the others is
 * shown. A row added here comes along while its place exists; the row of a proposal the review
 * no longer has does not. useDraftRefresh.ts takes the edits, usePlanModel.ts opens with them.
 */

import { draftRowKey, manualDraftActivities, savedRow, storedRow } from '@/domain/activities/draftActivities';
import type { DraftActivity, SavedDraftActivity } from '@/domain/activities/draftActivities';
import type { DraftSource } from '@/domain/activities/drafts';
import { sameData } from '@/shared/types/sameData';

type RowFields = Omit<SavedDraftActivity, 'id' | 'activityKey'>;

/** What was typed in a plan: the rows it changed, each with the fields that changed, and the activity the plan was opened for. */
export type TypedPlan = {
  readonly edits: readonly { readonly row: SavedDraftActivity; readonly fields: Partial<RowFields> }[];
  readonly activityFocus: string | undefined;
};

/** The edits of `rows` since `savedRows`. With edits outside the activity the plan was opened for, every activity is shown. */
export function typedPlan(
  rows: readonly DraftActivity[],
  savedRows: readonly DraftActivity[],
  activityFocus: string | undefined,
): TypedPlan {
  const before = new Map(savedRows.map((row) => [row.id, storedRow(savedRow(row))]));
  const edits = rows.flatMap((edited) => {
    const row = storedRow(savedRow(edited));
    const fields = typedFields(row, before.get(row.id));
    return Object.keys(fields).length ? [{ row, fields }] : [];
  });
  const inFocus = edits.every(({ row }) => row.activityKey === activityFocus);
  return { edits, activityFocus: inFocus ? activityFocus : undefined };
}

/** The rows a plan opens with, `rows` as read, with what was typed in them and the rows added by hand. */
export function withTypedEdits(rows: readonly DraftActivity[], typed: TypedPlan, source: DraftSource): DraftActivity[] {
  const fieldsByKey = new Map(typed.edits.map(({ row, fields }) => [draftRowKey(row), fields]));
  const read = new Set(rows.map((row) => draftRowKey(savedRow(row))));
  const added = typed.edits.flatMap(({ row }) => (read.has(draftRowKey(row)) ? [] : [row]));
  return [
    ...rows.flatMap((row) => {
      const fields = fieldsByKey.get(draftRowKey(savedRow(row)));
      return fields ? withFields(row, fields, source) : [row];
    }),
    // Only rows added by hand: a row that answers a proposal goes with it.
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
