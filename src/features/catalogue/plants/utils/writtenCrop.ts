/*
 * The crop draft beside what a save wrote of it. A draft as written is the loaded one of the next
 * save: its removed rows gone, its overrides the entry's own, and each row at the version the save
 * answered, when it answered. A press whose answer was lost is sent again before the next one, and
 * the draft on screen is put on top of what it wrote, so the next save changes only the rest.
 * See docs/catalogues.md, "Crops, cultivars and reference guidance".
 */

import type { ReferenceRow } from '@/domain/catalogue/referenceTables';

import { rowStatus } from './cropEditor';
import type { CropDraft, CropDraftState, EditorRow, RowRevision, WrittenCrop } from './cropEditor';
import { withoutTexts } from './draftTexts';

/** The draft as its save wrote it, at the versions in `rows` when the save answered them. */
export function writtenDraft({ draft, initialDraft }: CropDraftState, rows?: WrittenCrop['rows']): CropDraft {
  return {
    ...draft,
    rows: draft.rows.flatMap((row) => {
      if (row.removed) return [];
      const revision = rows?.get(row.key);
      if (revision) return [ownRow(row, revision)];
      // A depth emptied is not removed from the form: it goes back to what the entry inherits.
      if (revision === null) return [{ ...row, original: undefined, inherited: !!row.source }];
      return [rowStatus(row, initialDraft) === 'overridden' ? { ...row, inherited: false } : row];
    }),
  };
}

/**
 * The draft `now` on top of what the press `sent` wrote: a row it wrote is changed at its new
 * version, a row it added and the person took away since is removed, and a row it removed and the
 * person put back is a new one.
 */
export function onWhatWasWritten(now: CropDraft, sent: CropDraftState, rows: WrittenCrop['rows']): CropDraftState {
  // Translations are written after the entry: what was typed over one is still to write.
  const initialDraft = withoutTexts(writtenDraft(sent, rows));
  const gone = initialDraft.rows.filter((row) => !now.rows.some((item) => item.key === row.key));
  return {
    initialDraft,
    draft: {
      ...now,
      rows: [
        ...now.rows.flatMap((row) => {
          const revision = rows.get(row.key);
          if (revision) return [ownRow(row, revision, takenBack(row, sent.initialDraft))];
          if (revision === undefined) return [row];
          if (row.removed) return [];
          return [{ ...row, original: undefined, inherited: !!row.source }];
        }),
        ...gone.map((row) => ({ ...row, removed: true })),
      ],
    },
  };
}

// The row as the entry's own, at the version a save wrote it.
function ownRow(row: EditorRow, revision: RowRevision, removed = row.removed): EditorRow {
  const original: ReferenceRow = { ...row.original, ...revision };
  return { ...row, original, inherited: false, removed };
}

// An inherited row left as it was loaded: the override the press wrote is not wanted any more. An
// emptied depth says so by its values.
function takenBack(row: EditorRow, loaded: CropDraft): boolean {
  if (row.table === 'plant_depths') return row.removed;
  return row.removed || (row.inherited && rowStatus(row, loaded) === 'unchanged');
}
