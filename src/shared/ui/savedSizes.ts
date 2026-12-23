/*
 * What the forms of a position or a size share: a typed measure is brought to the step the layout
 * keeps to, and the form then says which ones it changed; and when the value of a field changes under
 * the form, as with Undo, a field still being typed keeps what was typed.
 */

import type { I18n, TranslationKey } from '@/shared/i18n/i18n';
import { formatLengthIn } from '@/shared/units/length';
import type { LengthUnit } from '@/shared/units/length';

/** The measures of a bed, an area or the garden, in the order a form asks for them. */
export const sizeKeys = ['xCm', 'yCm', 'widthCm', 'lengthCm'] as const;

export type SizeKey = (typeof sizeKeys)[number];

/** The measures a form rounded, each at the value it was saved with. */
export type RoundedSizes = Partial<Readonly<Record<SizeKey, number>>>;

const roundedTexts = {
  xCm: 'editor.roundedLeft',
  yCm: 'editor.roundedTop',
  widthCm: 'editor.roundedWidth',
  lengthCm: 'editor.roundedLength',
} as const satisfies Record<SizeKey, TranslationKey>;

/** What a field shows when its value goes from `before` to `now`: the new value, unless something else was typed. */
export function followed(typed: string, before: string | number | undefined, now: string | number): string {
  return before === undefined || typed === String(before) ? String(now) : typed;
}

/** The measures whose saved value is not the one typed. */
export function roundedSizes(
  typed: Partial<Readonly<Record<SizeKey, string>>>,
  saved: Partial<Readonly<Record<SizeKey, number>>>,
): RoundedSizes {
  const changed = sizeKeys.filter((key) => saved[key] !== undefined && Number(typed[key]) !== saved[key]);
  return Object.fromEntries(changed.map((key) => [key, saved[key]]));
}

/** "Length rounded to 85 cm.", in the unit it was typed in. */
export function roundedSideText(key: SizeKey, sizeCm: number, { t, locale }: I18n, unit: LengthUnit): string {
  return t(roundedTexts[key], { size: formatLengthIn(unit, sizeCm, locale) });
}

/** "Saved. Length rounded to 85 cm.", or nothing when no measure was rounded. */
export function roundedText(rounded: RoundedSizes, i18n: I18n, unit: LengthUnit = 'cm'): string {
  const texts = sizeKeys.flatMap((key) => {
    const sizeCm = rounded[key];
    return sizeCm === undefined ? [] : [roundedSideText(key, sizeCm, i18n, unit)];
  });
  return texts.length ? i18n.t('editor.savedRounded', { rounded: texts.join(' ') }) : '';
}
