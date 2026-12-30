/*
 * What a closed block or line of a crop's page says it holds: how many fields are filled, how
 * many of each thing there are, or that there is nothing, so that what is missing shows without
 * opening. It counts the draft, so a change shows before it is saved.
 * See docs/catalogues.md, "Crops, cultivars and reference guidance".
 */

import { formatWindows } from '@/domain/catalogue/calendarMonths';
import { referenceSections } from '@/domain/catalogue/referenceTables';
import { automaticFamilyPredecessor } from '@/domain/catalogue/rotationRules';
import type { EditedCrop } from '@/features/catalogue/plants/types/cropEditorView';
import { storedOptionText } from '@/features/catalogue/reference/utils/storedOptionText';
import type { TranslationKey, Translator } from '@/shared/i18n/i18n';

import { formText } from './cropEditor';
import type { EditorRow } from './cropEditor';
import { inheritedDetail } from './cropInheritance';

/** How many of the details of a crop or cultivar have a value, its own or the one it takes. */
export function detailsSummary(view: EditedCrop, t: Translator): string {
  const { draft, cultivarId } = view;
  const keys = [
    ...(cultivarId ? [] : ['family_id', 'scientific_name']),
    ...referenceSections.plant_cultivars.fields
      .map(({ key }) => key)
      .filter((key) => !['name', 'crop_id'].includes(key)),
  ];
  const filled = keys.filter((key) => draft.details[key] || formText(inheritedDetail(view, key)));
  return filledSummary(t, filled.length, keys.length);
}

/** How many of the fields of the care guidance have a value, the cultivar's own or its crop's. */
export function guidanceSummary({ care, baseCare, cultivarId }: EditedCrop, t: Translator): string {
  const base = cultivarId ? baseCare : undefined;
  const fields = referenceSections.plant_guidance.fields.filter((field) => !field.reference);
  // The guidance names each field by its column.
  const values: Readonly<Record<string, unknown>> = { ...base };
  const filled = fields.filter(({ key }) => care.values[key] || formText(values[key]));
  return filledSummary(t, filled.length, fields.length);
}

/** The care rules that apply and stay. */
export const careSummary = (rows: readonly EditorRow[], t: Translator): string =>
  countSummary(t, 'catalogue.blockCares', kept(rows).filter((row) => row.values.applies !== 'false').length);

/** The planting methods with a depth, the entry's own or the one it takes. */
export const depthsSummary = (rows: readonly EditorRow[], t: Translator): string =>
  countSummary(t, 'catalogue.blockDepths', kept(rows).filter((row) => row.values.depth_cm || row.source).length);

/** The plants a crop grows well or badly with. */
export const companionsSummary = (rows: readonly EditorRow[], t: Translator): string =>
  countSummary(t, 'catalogue.blockCompanions', kept(rows).length);

/** The rotation rules, with the one the app applies by itself to a family when no rule says otherwise. */
export function rotationsSummary(rows: readonly EditorRow[], familyId: string | undefined, t: Translator): string {
  const automatic = automaticFamilyPredecessor(familyId);
  const added = automatic && !kept(rows).some((row) => row.values.target === automatic) ? 1 : 0;
  return countSummary(t, 'catalogue.blockRules', kept(rows).length + added);
}

/** The activities of the growing calendar. */
export const calendarSummary = (rows: readonly EditorRow[], t: Translator): string =>
  countSummary(t, 'catalogue.blockActivities', kept(rows).length);

/** What one activity of the calendar is, and in which months: "Transplant · May–Jun". */
export function activitySummary({ values, windows }: EditorRow, t: Translator, locale: string): string {
  const activity = values.activity ? storedOptionText(t, values.activity) : '';
  return [activity, formatWindows(windows, locale)].filter(Boolean).join(' · ');
}

const kept = (rows: readonly EditorRow[]): readonly EditorRow[] => rows.filter((row) => !row.removed);

const filledSummary = (t: Translator, count: number, total: number): string =>
  count ? t('catalogue.blockFields', { count, total }) : t('catalogue.blockEmpty');

// "13 cares", in the words of `key`, or that there is nothing.
const countSummary = (t: Translator, key: TranslationKey, count: number): string =>
  count ? t(key, { count }) : t('catalogue.blockEmpty');
