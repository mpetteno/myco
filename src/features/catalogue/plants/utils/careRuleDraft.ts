/*
 * The care rules in the crop editor's draft: a row for each rule the entry has or inherits, as
 * form text, a new one, and what a save sends of one. A row holds the rule the entry would save:
 * its own, else a copy of the one it inherits, which is saved as a replacement once it is changed
 * or switched off. See docs/catalogues.md, "Care after planting".
 */

import { careRulesOf, isCareSource } from '@/domain/catalogue/careRules';
import type { CareEntry } from '@/domain/catalogue/careRules';
import { mulchAdvices } from '@/domain/catalogue/referenceOptions';
import type { MulchAdvice } from '@/domain/catalogue/referenceOptions';
import type { CareRule } from '@/domain/catalogue/referenceTables';
import type { TranslationKey } from '@/shared/i18n/i18n';

import type { EditorRow } from './cropEditor';

const numberKeys = [
  'start_days',
  'repeat_days',
  'end_days',
  'start_month',
  'end_month',
  'sowing_start_days',
  'then_days',
] as const;

// What a rule holds only when it is a mulch rule, and what a mulch rule never holds.
const mulchOnly = { mulch_advice: null, mulch_form: null, sowing_start_days: null };
const neverOfMulch = { repeat_days: null, product_category_id: null, then_name: null, then_days: null };
const noDays = { start_days: null, sowing_start_days: null, end_days: null };
const noSeason = { start_month: null, end_month: null };

const careOrigins = ['family', 'crop'] as const;

/** Where the rule a row replaces is written, for a row that replaces one. */
export type CareOrigin = (typeof careOrigins)[number];

/** The key of a care rule's row in the draft, from the id of the rule it stands for or, for a new one, an id of its own. */
export const careRowKey = (id: string): string => `care-${id}`;

/** A row for each care rule `entry` has or inherits; one its crop switched off does not reach a cultivar. */
export function careRuleRows(rules: readonly CareRule[], entry: CareEntry): EditorRow[] {
  return careRulesOf(rules, entry).flatMap(({ root, own, inherited }) => {
    const shown = own ?? inherited;
    if (!shown || (!own && !shown.applies)) return [];
    return [careRow(careRowKey(root.id), { ...ruleValues(shown), ...replaced(root, own) }, own, inherited)];
  });
}

/** A new rule of the entry's own: a top dressing without timing, to be filled in. */
export function newCareRule(key: string): EditorRow {
  return careRow(key, { ...ruleValues(undefined), applies: 'true', replaces_id: '', origin: '' });
}

/** A rule row as a save takes it, for the entry that is edited: the cultivar, else the crop, else the family. */
export function careRuleDetails(
  values: Record<string, string>,
  { familyId, cropId, cultivarId }: CareEntry,
): Record<string, unknown> {
  const ofCrop = cultivarId ? undefined : cropId;
  return {
    ...careRuleColumns(values),
    family_id: cultivarId || cropId ? null : (familyId ?? null),
    crop_id: ofCrop ?? null,
    cultivar_id: cultivarId ?? null,
    replaces_id: values.replaces_id || null,
    applies: values.applies !== 'false',
  };
}

/** The form's choice of whether to mulch: advised until another is chosen. */
export const mulchAdviceOf = (values: Record<string, string>): MulchAdvice =>
  mulchAdvices.find((advice) => advice === values.mulch_advice) ?? 'advised';

/** The message for the care rules that cannot be saved, when one of them cannot. */
export function careRuleProblem(rows: readonly EditorRow[]): TranslationKey | undefined {
  const rules = rows.filter((row) => row.table === 'care_rules' && !row.removed).map((row) => row.values);
  if (!rules.every(({ source_url: url }) => !url.trim() || isCareSource(url.trim())))
    return 'catalogue.careSourceInvalid';
  return rules
    .filter(({ kind, applies }) => kind !== 'mulch' && applies !== 'false')
    .map(secondStepProblem)
    .find(Boolean);
}

// What stops the second step of a care from being saved: the database checks the same.
function secondStepProblem(values: Record<string, string>): TranslationKey | undefined {
  const named = values.then_name.trim() !== '';
  if (!named) return values.then_days === '' ? undefined : 'catalogue.careThenNameMissing';
  if (values.repeat_days !== '' || (values.start_days === '' && values.start_month === ''))
    return 'catalogue.careThenNotAllowed';
  return values.then_days === '' && values.end_month === '' ? 'catalogue.careThenWhen' : undefined;
}

// What a rule says, as its columns. A mulch rule keeps only what its advice can use: no days for
// a sheet, which goes down before the planting, and neither days nor season nor form for "better without".
function careRuleColumns(values: Record<string, string>): Record<string, unknown> {
  const columns = {
    kind: values.kind,
    name: values.name.trim(),
    notes: values.notes.trim(),
    condition_notes: values.condition_notes.trim(),
    ...Object.fromEntries(numberKeys.map((key) => [key, values[key] === '' ? null : Number(values[key])])),
    product_category_id: values.product_category_id || null,
    source_url: values.source_url.trim(),
    then_name: values.then_name.trim() || null,
  };
  if (values.kind !== 'mulch') return { ...columns, ...mulchOnly };
  const advice = mulchAdviceOf(values);
  const form = advice === 'avoid' ? null : values.mulch_form || null;
  return {
    ...columns,
    ...neverOfMulch,
    mulch_advice: advice,
    mulch_form: form,
    ...(form === 'sheet' || advice === 'avoid' ? noDays : {}),
    ...(advice === 'avoid' ? noSeason : {}),
  };
}

function careRow(key: string, values: Record<string, string>, own?: CareRule, inherited?: CareRule): EditorRow {
  return {
    key,
    table: 'care_rules',
    values,
    original: own,
    source: own ? undefined : inherited,
    inherited: !own && !!inherited,
    removed: false,
    windows: [],
  };
}

// The columns of a rule the form edits, as form text; those of a new rule when there is none.
function ruleValues(rule: CareRule | undefined): Record<string, string> {
  return {
    kind: rule?.kind ?? 'feeding',
    name: rule?.name ?? '',
    notes: rule?.notes ?? '',
    condition_notes: rule?.condition_notes ?? '',
    ...Object.fromEntries(numberKeys.map((key) => [key, rule?.[key] == null ? '' : String(rule[key])])),
    product_category_id: rule?.product_category_id ?? '',
    source_url: rule?.source_url ?? '',
    mulch_advice: rule?.mulch_advice ?? '',
    mulch_form: rule?.mulch_form ?? '',
    then_name: rule?.then_name ?? '',
  };
}

// What a row says of the rule it stands for: whether it applies, and the rule it replaces with
// where that one is written, both empty for a rule the entry wrote itself.
function replaced(root: CareRule, own: CareRule | undefined): Record<string, string> {
  const origin: CareOrigin | '' = root.family_id ? 'family' : 'crop';
  return {
    applies: String(own?.applies ?? true),
    replaces_id: own === root ? '' : root.id,
    origin: own === root ? '' : origin,
  };
}
