/*
 * The crop editor's draft and what is saved from it. What each row is beside the loaded draft
 * (rowStatus) decides whether the draft has changed, the row's badge, and whether it becomes a
 * change, in the shape the save_crop function reads; cropDraft.ts builds the draft.
 * See docs/catalogues.md, "Crops, cultivars and reference guidance".
 */

import type { CompanionTarget } from '@/domain/catalogue/catalogue';
import { orderedTargets, parseCompanionTargetKey, targetKinds } from '@/domain/catalogue/catalogue';
import { formatsText, textFormats } from '@/domain/catalogue/formats';
import { referenceSections, seedbedGrowingDayKeys, seedbedSurvivalKey } from '@/domain/catalogue/referenceTables';
import type { ReferenceField, ReferenceRow } from '@/domain/catalogue/referenceTables';
import type { RowTexts } from '@/features/catalogue/localization/utils/textEdits';
import { isTextList } from '@/shared/supabase/rows';
import { sameData } from '@/shared/types/sameData';

import { careRuleDetails } from './careRuleDraft';

export type RelationshipTable = Extract<EditorTable, 'companion_rules' | 'rotation_rules'>;

const editorTables = [
  'plant_guidance',
  'plant_depths',
  'companion_rules',
  'rotation_rules',
  'care_rules',
  'plant_calendar_entries',
] as const;

export type EditorTable = (typeof editorTables)[number];

export type EditorRow = {
  key: string;
  table: EditorTable;
  values: Record<string, string>;
  original?: ReferenceRow;
  source?: ReferenceRow;
  inherited: boolean;
  removed: boolean;
  windows: readonly { start_month: number; end_month: number }[];
  /** What was typed over the translations of its texts. */
  texts?: RowTexts;
};

/** The other crop a relationship row points at, and how the two relate. */
export type RelationshipLink = { readonly target: string; readonly relationship: string };

// What a change is saved for: the entry, and the crop it belongs to.
type ChangeOwner = { readonly owner: CompanionTarget; readonly cropId: string; readonly cultivarId?: string };

/** The entry's details as form text, what was typed over their translations, and its rows. */
export type CropDraft = { details: Record<string, string>; texts?: RowTexts; rows: readonly EditorRow[] };

/** The draft as loaded, which a save compares against, and the draft as edited. */
export type CropDraftState = { readonly initialDraft: CropDraft; readonly draft: CropDraft };

const rowStatuses = ['unchanged', 'changed', 'overridden', 'new', 'removed'] as const;

/**
 * A row beside the draft as loaded: as loaded, changed, an inherited row changed for this entry
 * (overridden), added by the draft, or a saved row the draft removes.
 */
export type RowStatus = (typeof rowStatuses)[number];

export type CropChange = {
  table: EditorTable;
  id: string | null;
  version: number | null;
  details: Record<string, unknown>;
  remove: boolean;
  source_id?: string;
  source_version?: number;
  windows: EditorRow['windows'];
};

/** The id and the version a save wrote a row at. */
export type RowRevision = { readonly id: string; readonly version: number };

/** What save_crop wrote: the entry's version and its crop's, and each changed row by its key, none for a row removed. */
export type WrittenCrop = {
  readonly version: number;
  readonly cropVersion: number;
  readonly rows: ReadonlyMap<string, RowRevision | null>;
};

export const editorOwner = (cropId: string, cultivarId?: string): CompanionTarget => ({
  kind: cultivarId ? 'cultivar' : 'crop',
  id: cultivarId ?? cropId,
});

/**
 * A saved value as form text: empty for none. Catalogue columns hold text, numbers and yes/no
 * values; anything else would be a bug, and shows as JSON rather than "[object Object]".
 */
export function formText(value: unknown): string {
  if (value == null) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  // A list of texts, such as the formats, is one on each line.
  if (isTextList(value)) return formatsText(value);
  return JSON.stringify(value);
}

/** What `row` is beside the draft `initial` it was loaded in; see RowStatus. */
export function rowStatus(row: EditorRow, initialDraft: CropDraft): RowStatus {
  const before = initialDraft.rows.find((item) => item.key === row.key);
  if (!before) return 'new';
  if (row.removed && !before.removed) return 'removed';
  if (sameData(row, before)) return 'unchanged';
  return row.inherited ? 'overridden' : 'changed';
}

/** Whether `draft` differs from `initial`: a detail, or a row that is not as loaded. */
export function draftChanged(draft: CropDraft, initialDraft: CropDraft): boolean {
  return (
    !sameData(draft.details, initialDraft.details) ||
    !sameData(draft.texts, initialDraft.texts) ||
    draft.rows.length !== initialDraft.rows.length ||
    draft.rows.some((row) => rowStatus(row, initialDraft) !== 'unchanged')
  );
}

export function cropDetailsPayload(draft: CropDraft): Record<string, string | number | boolean | string[] | null> {
  return Object.fromEntries(Object.entries(draft.details).map(([key, value]) => [key, detailValue(key, value)]));
}

/**
 * What a save changes of the entry's rows, each under the key of its row, in the order save_crop
 * makes and answers them: the rows taken away first, so one added may be of the same activity, or
 * the same link, as one that goes.
 */
export function cropChanges(
  draft: CropDraft,
  initialDraft: CropDraft,
  cropId: string,
  cultivarId?: string,
): { readonly key: string; readonly change: CropChange }[] {
  const edited: ChangeOwner = { owner: editorOwner(cropId, cultivarId), cropId, cultivarId };
  const rows = [...draft.rows.filter((row) => row.removed), ...draft.rows.filter((row) => !row.removed)];
  // A crop that changes family leaves the care rules of the old one, and what it replaced of them.
  const leftFamily = draft.details.family_id !== initialDraft.details.family_id;
  return rows.flatMap((row) => {
    if (rowStatus(row, initialDraft) === 'unchanged' || (row.removed && !row.original)) return [];
    if (leftFamily && row.values.origin === 'family') return [];
    const change = rowChange(
      row,
      initialDraft.rows.find((item) => item.key === row.key),
      edited,
    );
    return change ? [{ key: row.key, change }] : [];
  });
}

/** `draft` with `target` linked in `table`: an existing row moved, or a new row under `key`. */
export function linkCropRelationship(
  draft: CropDraft,
  initialDraft: CropDraft,
  table: RelationshipTable,
  { target, relationship, key }: RelationshipLink & { readonly key: string },
): CropDraft {
  const existing = draft.rows.find((row) => row.table === table && row.values.target === target);
  if (existing) {
    const before = initialDraft.rows.find((row) => row.key === existing.key);
    const next =
      existing.inherited && before?.values.relationship === relationship
        ? structuredClone(before)
        : {
            ...existing,
            removed: false,
            values: { ...existing.values, relationship, ...(!existing.original ? { notes: '' } : {}) },
          };
    return { ...draft, rows: draft.rows.map((row) => (row.key === existing.key ? next : row)) };
  }
  return {
    ...draft,
    rows: [
      ...draft.rows,
      {
        key,
        table,
        values: { target, relationship, notes: '' },
        inherited: false,
        removed: false,
        windows: [],
      },
    ],
  };
}

export function removeCropRelationship(draft: CropDraft, initialDraft: CropDraft, key: string): CropDraft {
  const row = draft.rows.find((item) => item.key === key);
  if (!row) return draft;
  if (row.original)
    return { ...draft, rows: draft.rows.map((item) => (item.key === key ? { ...item, removed: true } : item)) };
  const before = initialDraft.rows.find((item) => item.key === key);
  return {
    ...draft,
    rows: before
      ? draft.rows.map((item) => (item.key === key ? structuredClone(before) : item))
      : draft.rows.filter((item) => item.key !== key),
  };
}

// A detail as save_crop reads it. A name or a note left empty is saved as empty text, the formats as their list,
// any other detail as none.
function detailValue(key: string, value: string): string | number | boolean | string[] | null {
  if (key === 'formats') return textFormats(value);
  if (key.endsWith('_cm')) return fieldValue('number', value);
  if (key === 'moon_preference') return fieldValue('choice', value);
  if (key === 'living_mulch_enabled') return fieldValue('boolean', value);
  return value.trim();
}

// What a save sends of a changed row; nothing for a depth emptied that was never saved.
function rowChange(row: EditorRow, before: EditorRow | undefined, edited: ChangeOwner): CropChange | undefined {
  let details: Record<string, unknown> = { ...row.values };
  let remove = row.removed;
  if (row.table === 'plant_guidance') details = guidanceDetails(row, before);
  else if (row.table === 'plant_depths') {
    remove ||= row.values.depth_cm === '' && row.values.notes === '';
    if (remove && !row.original) return undefined;
    details.depth_cm = Number(row.values.depth_cm || row.source?.depth_cm);
  } else if (row.table === 'companion_rules' || row.table === 'rotation_rules')
    details = relationshipDetails(row, edited.owner);
  else if (row.table === 'care_rules') details = careRuleDetails(row.values, edited);
  if (['plant_guidance', 'plant_depths', 'plant_calendar_entries'].includes(row.table))
    Object.assign(details, { crop_id: edited.cropId, cultivar_id: edited.cultivarId ?? null });
  return {
    table: row.table,
    id: row.original?.id ?? null,
    version: row.original?.version ?? null,
    details,
    remove,
    ...(row.source ? { source_id: row.source.id, source_version: row.source.version } : {}),
    windows: row.windows,
  };
}

// The care fields to save. Growing days go only when one of them changed, and the seedbed
// survival rate only when it changed itself.
function guidanceDetails(row: EditorRow, before: EditorRow | undefined): Record<string, unknown> {
  const growingDaysChanged = seedbedGrowingDayKeys.some((key) => row.values[key] !== before?.values[key]);
  return Object.fromEntries(
    referenceSections.plant_guidance.fields
      .filter(
        (field) =>
          !field.reference &&
          (growingDaysChanged || !seedbedGrowingDayKeys.some((key) => key === field.key)) &&
          (field.key !== seedbedSurvivalKey || row.values[field.key] !== before?.values[field.key]),
      )
      .map((field) => [field.key, fieldValue(field.type, row.values[field.key])]),
  );
}

// A field's form text as the database takes it: a number, yes or no, or the text; nothing when empty.
function fieldValue(type: ReferenceField['type'], value: string): string | number | boolean | null {
  if (value === '') return null;
  if (type === 'boolean') return value === 'true';
  return type === 'number' ? Number(value) : value;
}

// A relationship row as its table stores it: one id column set per side, the others null.
function relationshipDetails(row: EditorRow, owner: CompanionTarget): Record<string, unknown> {
  const other = parseCompanionTargetKey(row.values.target);
  const companion = row.table === 'companion_rules';
  // A row is made from a listed target, so its other side reads; one that did not would name no entry.
  const sides = other && companion ? orderedTargets(owner, other) : [owner, other];
  const details: Record<string, unknown> = { relationship: row.values.relationship, notes: row.values.notes };
  sides.forEach((target, side) => {
    const keys = companion ? companionColumns(side) : rotationColumns(side);
    targetKinds.forEach((kind, index) => {
      details[keys[index]] = target?.kind === kind ? target.id : null;
    });
  });
  return details;
}

function companionColumns(index: number): string[] {
  const side = index ? 'b' : 'a';
  return [`family_${side}_id`, `crop_${side}_id`, `cultivar_${side}_id`];
}

function rotationColumns(index: number): string[] {
  const side = index ? 'previous' : 'current';
  return [`${side}_family_id`, `${side}_crop_id`, `${side}_cultivar_id`];
}
