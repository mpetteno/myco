/*
 * The texts typed over translations in the rows of an editor's draft (textEdits.ts): read and
 * changed row by row, turned into the translations a save asks for, and dropped once written.
 * A row the draft adds in place of an inherited one asks for the translations of that one too.
 * See docs/localization.md, "Editing catalogue translations".
 */

import type { TextEdits, TextSave } from '@/features/catalogue/localization/utils/textEdits';

import type { CropDraft, RowRevision, WrittenCrop } from './cropEditor';

/** The row of the draft that holds the entry's own details. */
export const DETAILS_SLOT = 'details';

/** What a text field of an editor reads and changes; `edit` changes the draft. */
export function draftTextEdits(draft: CropDraft | undefined, edit: TextEdits['edit']): TextEdits {
  return {
    edited: (slot, field) => {
      const texts = slot === DETAILS_SLOT ? draft?.texts : draft?.rows.find((row) => row.key === slot)?.texts;
      return texts?.[field];
    },
    edit,
  };
}

/** The draft with nothing typed over a translation any more. */
export function withoutTexts(draft: CropDraft): CropDraft {
  return { ...draft, texts: undefined, rows: draft.rows.map((row) => ({ ...row, texts: undefined })) };
}

/** The translations a save of the crop editor asks for: of the entry's details and of each row it wrote. */
export function cropTextSaves(
  draft: CropDraft,
  { cropId, cultivarId }: { readonly cropId: string; readonly cultivarId?: string },
  written: WrittenCrop,
): TextSave[] {
  const entry: TextSave = {
    entity: cultivarId ? 'plant_cultivars' : 'crops',
    written: { id: cultivarId ?? cropId, version: written.version },
    saved: draft.details,
    edits: draft.texts,
  };
  return [...(draft.texts ? [entry] : []), ...rowTextSaves(draft, written.rows)];
}

/**
 * The translations the rows of `draft` ask for: each at the revision `written` answered for it,
 * else at the one it was read at.
 */
export function rowTextSaves(draft: CropDraft, written: ReadonlyMap<string, RowRevision | null>): TextSave[] {
  return draft.rows.flatMap((row): TextSave[] => {
    const saved = written.get(row.key) ?? row.original;
    const copiedFrom = row.original ? undefined : row.source;
    if (row.removed || !saved || (!row.texts && !copiedFrom)) return [];
    const revision = { id: saved.id, version: saved.version };
    return [{ entity: row.table, written: revision, saved: row.values, edits: row.texts, copiedFrom }];
  });
}
