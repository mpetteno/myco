/*
 * Builds the crop editor's draft from the loaded catalogue: the crop's or cultivar's details and
 * a row for each guidance, depth, rule and calendar entry it owns or inherits, as form text.
 * See docs/catalogues.md, "Crops, cultivars and reference guidance".
 */

import type { PlantCatalogue, CompanionRule, CompanionTarget, Crop } from '@/domain/catalogue/catalogue';
import { targetKey } from '@/domain/catalogue/catalogue';
import { effectiveCalendar } from '@/domain/catalogue/cropGuidance';
import { referenceSections } from '@/domain/catalogue/referenceModel';
import type { ReferenceTablesWithCrops, ReferenceRow, RotationRule } from '@/domain/catalogue/referenceModel';
import { plantingMethods } from '@/domain/catalogue/referenceOptions';
import type { RuleSide } from '@/domain/catalogue/rotationRules';
import { cropColumns, cultivarColumns } from '@/features/catalogue/utils/catalogueColumns';

import { editorOwner, formText } from './cropEditor';
import type { CropDraft, EditorRow, EditorTable } from './cropEditor';

// A row that is already saved outranks any new one about the same pair.
const SAVED_ROW_PRIORITY = 100;

// How specific a rule's side is: a variety outranks a crop, a crop outranks a family.
const targetWeights: Record<CompanionTarget['kind'], number> = { family: 0, crop: 1, cultivar: 3 };

const detailKeys = [
  'name',
  'notes',
  'plant_spacing_cm',
  'row_spacing_cm',
  'border_distance_cm',
  'living_mulch_enabled',
  'moon_preference',
];

// The entry being edited and the crop it belongs to.
type DraftScope = {
  readonly data: ReferenceTablesWithCrops;
  readonly cropId: string;
  readonly cultivarId?: string;
  readonly crop: Crop;
  readonly ownerKey: string;
};

// A row before it is turned into form text: what it holds, and the saved rows behind it.
type RowSource = {
  readonly table: EditorTable;
  readonly key: string;
  readonly values: Record<string, unknown>;
  readonly original?: ReferenceRow;
  readonly source?: ReferenceRow;
};

// A relationship row and how far its rule outranks others about the same crop.
type RankedRow = { readonly row: EditorRow; readonly priority: number };

/**
 * The editor's draft of a crop, or of one of its cultivars when cultivarId is given; nothing when
 * the entry is not in the data (removed since the list was read).
 */
export function createCropDraft(
  data: ReferenceTablesWithCrops,
  catalogue: PlantCatalogue,
  cropId: string,
  cultivarId?: string,
): CropDraft | undefined {
  const crop = catalogue.crops.find((item) => item.id === cropId);
  const cultivar = cultivarId ? catalogue.cultivars?.find((item) => item.id === cultivarId) : undefined;
  if (!crop || (cultivarId && !cultivar)) return undefined;
  // The details as the form names them: by their columns.
  const current = cultivar ? cultivarColumns(cultivar) : cropColumns(crop);
  const scope: DraftScope = { data, cropId, cultivarId, crop, ownerKey: targetKey(editorOwner(cropId, cultivarId)) };
  const rows: EditorRow[] = [
    careRow(scope),
    ...depthRows(scope),
    ...uniqueRelationships(companionRows(scope, catalogue.rules)),
    ...uniqueRelationships(rotationRows(scope)),
    ...calendarRows(scope),
  ];
  const fields = [...detailKeys, ...(!cultivarId ? ['family_id', 'scientific_name'] : [])];
  return {
    details: strings(
      Object.fromEntries(
        fields.map((key) => [key, key === 'moon_preference' && !cultivarId ? (current[key] ?? 'any') : current[key]]),
      ),
    ),
    rows,
  };
}

function draftRow({ table, key, values, original, source }: RowSource): EditorRow {
  return {
    table,
    key,
    values: strings(values),
    original,
    source,
    inherited: !!source && !original,
    removed: false,
    windows: [],
  };
}

// Whether a saved row belongs to the entry itself rather than to its crop.
function owns({ cropId, cultivarId }: DraftScope, row: ReferenceRow): boolean {
  return row.crop_id === cropId && (row.cultivar_id ?? null) === (cultivarId ?? null);
}

// Whether a rule's side names this entry, its crop or its family.
function matches({ cropId, cultivarId, crop }: DraftScope, target: CompanionTarget): boolean {
  if (target.kind === 'cultivar') return target.id === cultivarId;
  if (target.kind === 'crop') return target.id === cropId;
  return target.id === crop.familyId;
}

function careRow(scope: DraftScope): EditorRow {
  // The form names each field by its column.
  const care: ReferenceRow | undefined = scope.data.plant_guidance.find((row) => owns(scope, row));
  return draftRow({
    table: 'plant_guidance',
    key: 'care',
    values: Object.fromEntries(
      referenceSections.plant_guidance.fields
        .filter((field) => !field.reference)
        .map((field) => [field.key, care?.[field.key] ?? null]),
    ),
    original: care,
  });
}

// One row per planting method; a cultivar without its own depth shows the crop's.
function depthRows(scope: DraftScope): EditorRow[] {
  const { data, cropId, cultivarId } = scope;
  return plantingMethods.map((method) => {
    const own = data.plant_depths.find((item) => owns(scope, item) && item.planting_method === method);
    const base = cultivarId
      ? data.plant_depths.find(
          (item) => item.crop_id === cropId && !item.cultivar_id && item.planting_method === method,
        )
      : undefined;
    return draftRow({
      table: 'plant_depths',
      key: `depth-${method}`,
      values: { planting_method: method, depth_cm: own?.depth_cm ?? '', notes: own?.notes ?? '' },
      original: own,
      source: base,
    });
  });
}

function companionRows(scope: DraftScope, rules: readonly CompanionRule[]): RankedRow[] {
  return rules
    .filter((rule) => matches(scope, rule.first) || matches(scope, rule.second))
    .map((rule) => {
      const own = targetKey(rule.first) === scope.ownerKey || targetKey(rule.second) === scope.ownerKey;
      const raw = { ...rule, id: rule.id, version: rule.version } as ReferenceRow;
      const row = draftRow({
        table: 'companion_rules',
        key: `companion-${rule.id}`,
        values: { target: targetKey(otherSide(scope, rule)), relationship: rule.relationship, notes: rule.notes },
        original: own ? raw : undefined,
        source: own ? undefined : raw,
      });
      return {
        row,
        priority: own ? SAVED_ROW_PRIORITY : targetWeights[rule.first.kind] + targetWeights[rule.second.kind],
      };
    });
}

// The side of a companion rule that is not this entry (or its crop or family).
function otherSide(scope: DraftScope, rule: CompanionRule): CompanionTarget {
  if (targetKey(rule.first) === scope.ownerKey) return rule.second;
  if (targetKey(rule.second) === scope.ownerKey) return rule.first;
  return matches(scope, rule.first) ? rule.second : rule.first;
}

function rotationRows(scope: DraftScope): RankedRow[] {
  return scope.data.rotation_rules
    .filter((item) => matches(scope, currentTarget(item)))
    .map((item) => {
      const own = endpoint(item, 'current') === scope.ownerKey;
      const row = draftRow({
        table: 'rotation_rules',
        key: `rotation-${item.id}`,
        values: { target: endpoint(item, 'previous'), relationship: item.relationship, notes: item.notes },
        original: own ? item : undefined,
        source: own ? undefined : item,
      });
      const specificity =
        sideWeight(item.current_cultivar_id, item.current_crop_id) +
        sideWeight(item.previous_cultivar_id, item.previous_crop_id);
      return { row, priority: own ? SAVED_ROW_PRIORITY : specificity };
    });
}

// The crop a rotation rule is about, as its most specific side names it.
function currentTarget(rule: RotationRule): CompanionTarget {
  const id = String(rule.current_cultivar_id ?? rule.current_crop_id ?? rule.current_family_id);
  if (rule.current_cultivar_id) return { kind: 'cultivar', id };
  if (rule.current_crop_id) return { kind: 'crop', id };
  return { kind: 'family', id };
}

// The calendar the entry follows in every profile, each entry with its month windows.
function calendarRows(scope: DraftScope): EditorRow[] {
  const { data, cropId, cultivarId } = scope;
  return data.calendar_profiles
    .flatMap((profile) => effectiveCalendar(data, cropId, profile.id, cultivarId))
    .map((entry) => ({
      ...draftRow({
        table: 'plant_calendar_entries',
        key: `calendar-${entry.id}`,
        values: Object.fromEntries(
          (['calendar_profile_id', 'activity', 'planting_method', 'notes'] as const).map((key) => [key, entry[key]]),
        ),
        original: owns(scope, entry) ? entry : undefined,
        source: owns(scope, entry) ? undefined : entry,
      }),
      windows: data.calendar_windows
        .filter((window) => window.calendar_entry_id === entry.id)
        .map((window) => ({ start_month: window.start_month, end_month: window.end_month })),
    }));
}

function strings(values: Record<string, unknown>): Record<string, string> {
  return Object.fromEntries(Object.entries(values).map(([key, value]) => [key, formText(value)]));
}

// A rotation rule's side as `kind:id`, by the most specific id it names.
function endpoint(rule: RotationRule, side: RuleSide): string {
  const cultivar = rule[`${side}_cultivar_id`];
  if (cultivar) return targetKey({ kind: 'cultivar', id: cultivar });
  const crop = rule[`${side}_crop_id`];
  if (crop) return targetKey({ kind: 'crop', id: crop });
  return targetKey({ kind: 'family', id: String(rule[`${side}_family_id`]) });
}

// One row per other crop: the saved row first, then the most specific rule, then the warning.
function uniqueRelationships(rows: readonly RankedRow[]): EditorRow[] {
  const selected = new Map<string, RankedRow>();
  for (const item of rows) {
    const { target, relationship } = item.row.values;
    const previous = selected.get(target);
    if (
      !previous ||
      item.priority > previous.priority ||
      (item.priority === previous.priority && ['caution', 'avoid_after'].includes(relationship))
    )
      selected.set(target, item);
  }
  return [...selected.values()].map((item) => item.row);
}

function sideWeight(cultivarId: unknown, cropId: unknown): number {
  if (cultivarId) return targetWeights.cultivar;
  return cropId ? targetWeights.crop : targetWeights.family;
}
