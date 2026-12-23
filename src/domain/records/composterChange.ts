/*
 * What a record says of the composter it changed: added, edited, moved or removed. The database
 * saves what happened, not only a sentence, so each reader gets the title and the notes in their own
 * language, with the numbers written their way, until a correction gives the record words of its
 * own. A title longer than the database allows is cut, and the full name then goes in the notes.
 * See docs/saved-gardens.md, "Composters".
 */

import { MAX_TITLE_LENGTH } from '@/domain/fieldLimits';
import { composterShapeLabels } from '@/domain/layout/composter';
import type { ComposterDetails } from '@/domain/layout/composter';
import type { I18n, TranslationKey } from '@/shared/i18n/i18n';

/** What happened to a composter, with its name and sizes, and those before an edit. */
export type ComposterChange =
  | { readonly kind: 'added' | 'moved' | 'removed'; readonly composter: ComposterDetails }
  | { readonly kind: 'edited'; readonly composter: ComposterDetails; readonly previous: ComposterDetails };

/** The change as a record keeps it: `reworded` once a correction gave the record words of its own. */
export type RecordedComposterChange = ComposterChange & { readonly reworded?: boolean };

/** The title and the notes of a record. */
export type RecordWords = { readonly title: string; readonly notes: string };

type Worded = RecordWords & { readonly composterChange?: RecordedComposterChange };

const changeTitles = {
  added: 'composter.activity.added',
  moved: 'composter.activity.moved',
  removed: 'composter.activity.removed',
  edited: 'composter.activity.edited',
} as const satisfies Record<ComposterChange['kind'], TranslationKey>;

/** The title and the notes of a record for its reader: the saved ones, unless they are for the app to write. */
export function recordWords({ title, notes, composterChange }: Worded, i18n: I18n): RecordWords {
  if (!composterChange || composterChange.reworded) return { title, notes };
  return describeComposterChange(composterChange, i18n);
}

/** The records with their titles and notes in the reader's language. */
export function wordedRecords<Item extends Worded>(records: readonly Item[], i18n: I18n): Item[] {
  return records.map((record) => (record.composterChange ? { ...record, ...recordWords(record, i18n) } : record));
}

/** The title and the notes that say what happened to a composter; its sizes are in cm. */
export function describeComposterChange(change: ComposterChange, { t, locale }: I18n): RecordWords {
  const { composter, kind } = change;
  const titleCharacters = Array.from(t(changeTitles[kind], { name: composter.name }));
  const longTitle = titleCharacters.length > MAX_TITLE_LENGTH;
  const title = longTitle ? `${titleCharacters.slice(0, MAX_TITLE_LENGTH - 1).join('')}…` : titleCharacters.join('');
  const fieldValue = (field: string, value: string) => t('composter.activity.value', { field, value });
  const lines = longTitle ? [fieldValue(t('editor.name'), composter.name)] : [];
  const cm = new Intl.NumberFormat(locale, { style: 'unit', unit: 'centimeter' });
  function dimensions(details: ComposterDetails): [string, string][] {
    return details.shape === 'cube'
      ? [[t('composter.side'), cm.format(details.sideCm)]]
      : [
          [t('composter.radius'), cm.format(details.radiusCm)],
          [t('composter.height'), cm.format(details.heightCm)],
        ];
  }

  if (kind === 'added') {
    lines.push(fieldValue(t('composter.shape'), t(composterShapeLabels[composter.shape])));
    lines.push(...dimensions(composter).map(([field, value]) => fieldValue(field, value)));
  }

  if (kind === 'edited') {
    const { previous } = change;
    function fieldChange(field: string, before: string, after: string) {
      if (before !== after) lines.push(t('composter.activity.fieldChange', { field, before, after }));
    }
    fieldChange(t('editor.name'), previous.name, composter.name);
    fieldChange(
      t('composter.shape'),
      t(composterShapeLabels[previous.shape]),
      t(composterShapeLabels[composter.shape]),
    );
    const before = dimensions(previous);
    const after = dimensions(composter);
    if (composter.shape === previous.shape) {
      after.forEach(([field, value], index) => fieldChange(field, before[index][1], value));
    } else {
      const describe = (values: readonly [string, string][]) =>
        values.map(([field, value]) => `${field} ${value}`).join(', ');
      fieldChange(t('composter.activity.dimensions'), describe(before), describe(after));
    }
  }
  return { title, notes: lines.join('\n') };
}
