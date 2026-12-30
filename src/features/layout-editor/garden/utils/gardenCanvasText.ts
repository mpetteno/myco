/*
 * What the garden drawing says of itself to a screen reader: its size, its beds and its keys, and
 * the bed or composter that is selected.
 */

import type { Bed } from '@/domain/layout/bed';
import type { SizeCm } from '@/domain/layout/garden';
import type { I18n } from '@/shared/i18n/i18n';
import { formatSides } from '@/shared/units/length';

/** What the description of the drawing is made from. */
export type DescribedGarden = {
  dimensions: SizeCm;
  beds: readonly Bed[];
  selected: Bed | undefined;
  readOnly: boolean;
  /** Whether Enter opens a bed, which the description then says. */
  opensBeds: boolean;
};

/** The garden drawing in words: its size, how many beds it has, the selected one and the keys that work on it. */
export function gardenCanvasDescription(
  { t, locale }: I18n,
  { dimensions, beds, selected, readOnly, opensBeds }: DescribedGarden,
): string {
  return t(readOnly ? 'editor.canvasGardenReadOnly' : 'editor.canvasGarden', {
    ...formatSides(dimensions, locale),
    count: beds.length,
    selected: selected ? `${selectedBedText({ t, locale }, selected)} ` : '',
    inspect: opensBeds ? `${t('editor.canvasInspect')} ` : '',
    view: t('editor.canvasViewKeys'),
  });
}

/** What is selected, announced when the selection changes: the bed, else the composter's own text. */
export const gardenSelectionText = (i18n: I18n, bed: Bed | undefined, composterText: string): string =>
  bed ? selectedBedText(i18n, bed) : composterText;

const selectedBedText = ({ t, locale }: I18n, bed: Bed): string =>
  t('editor.canvasSelectedBed', { name: bed.name, ...formatSides(bed, locale) });
