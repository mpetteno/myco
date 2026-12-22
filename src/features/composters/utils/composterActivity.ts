/*
 * The title and notes of the activity that records a change to a composter: added, edited,
 * moved or removed. A title longer than the database allows is cut, and the full name then goes
 * in the notes. Dimensions are in cm, written in the reader's number format.
 * See docs/saved-gardens.md, "Composters".
 */

import { MAX_TITLE_LENGTH } from '@/domain/fieldLimits';
import { composterShapeLabels } from '@/domain/layout/composter';
import type { ComposterDetails } from '@/domain/layout/composter';
import type { Translator, TranslationKey } from '@/shared/i18n/i18n';

export type ComposterChange =
  | { kind: 'added' | 'moved' | 'removed'; composter: ComposterDetails }
  | { kind: 'edited'; composter: ComposterDetails; previous: ComposterDetails };

const changeTitles = {
  added: 'composter.activity.added',
  moved: 'composter.activity.moved',
  removed: 'composter.activity.removed',
  edited: 'composter.activity.edited',
} as const satisfies Record<ComposterChange['kind'], TranslationKey>;

export function describeComposterChange(
  change: ComposterChange,
  t: Translator,
  locale: string,
): { title: string; notes: string } {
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
