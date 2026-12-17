/*
 * The words around a crop editor field: what it inherits from the crop or family, and the
 * placeholder an empty field shows.
 */

import { DEFAULT_SEEDBED_SURVIVAL } from '@/domain/catalogue/cropGuidance';
import { seedbedSurvivalKey } from '@/domain/catalogue/referenceModel';
import type { Field } from '@/domain/catalogue/referenceModel';
import type { Translator } from '@/shared/i18n/i18n';

import { formText } from './cropEditor';

/** An inherited value in words: yes or no, a reference value's name, or unknown when there is none. */
export function inheritedText(t: Translator, text: (value: string) => string, inherited: unknown): string {
  if (inherited === '') return '';
  if (inherited == null) return t('catalogue.label.unknown');
  if (typeof inherited === 'boolean') return t(inherited ? 'catalogue.label.yes' : 'catalogue.label.no');
  return text(formText(inherited));
}

/** What an empty field shows: the inherited value, or the seedbed survival default. */
export function fieldPlaceholder(t: Translator, spec: Field, inherited: unknown, inheritedLabel: string): string {
  if (inherited != null && inherited !== '') return `${t('catalogue.inherited')}: ${inheritedLabel}`;
  return spec.key === seedbedSurvivalKey
    ? t('planning.seedbedSurvivalDefault', { rate: DEFAULT_SEEDBED_SURVIVAL })
    : '';
}
