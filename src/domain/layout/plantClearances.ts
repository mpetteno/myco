/*
 * The clearances of a row area: the least distance in cm from each edge to the centre of a
 * plant. Sides follow the bed's axes, not the rows. A side without a value takes the least
 * its crops allow; a value is on the 5 cm grid and never below that, as in the database.
 * See docs/areas.md, "Editor".
 */

import { english } from '@/shared/i18n/i18n';
import type { TranslationKey, Translator } from '@/shared/i18n/i18n';
import { isOneOf } from '@/shared/types/isOneOf';

import { isOnGridCm } from './garden';

export const clearanceSides = ['top', 'right', 'bottom', 'left'] as const;
export type ClearanceSide = (typeof clearanceSides)[number];

/** The message that names each side. */
export const clearanceSideLabels = {
  top: 'editor.top',
  right: 'editor.right',
  bottom: 'editor.bottom',
  left: 'editor.left',
} as const satisfies Record<ClearanceSide, TranslationKey>;

/** The message that names each side within a sentence, in lower case. */
export const clearanceSideNames = {
  top: 'editor.sideTop',
  right: 'editor.sideRight',
  bottom: 'editor.sideBottom',
  left: 'editor.sideLeft',
} as const satisfies Record<ClearanceSide, TranslationKey>;

export type PlantClearances = Partial<Readonly<Record<ClearanceSide, number>>>;

/** What the clearances of a row depend on: its own values and the smallest distance its crops allow. */
export type ClearanceArea = { readonly clearancesCm?: PlantClearances; readonly minimumClearanceCm: number };

export function effectiveClearances(area: ClearanceArea): Record<ClearanceSide, number> {
  const minimum = area.minimumClearanceCm;
  return Object.fromEntries(clearanceSides.map((side) => [side, area.clearancesCm?.[side] ?? minimum])) as Record<
    ClearanceSide,
    number
  >;
}

export function validateClearances(area: ClearanceArea, t: Translator = english): string | null {
  if (area.clearancesCm === undefined) return null;
  const values = area.clearancesCm,
    minimum = area.minimumClearanceCm;
  if (
    !values ||
    typeof values !== 'object' ||
    Array.isArray(values) ||
    Object.keys(values).some((key) => !isOneOf(clearanceSides, key)) ||
    Object.values(values).some((value) => !isOnGridCm(value) || value < minimum)
  )
    return t('planting.validation.minimum', { minimum });
  return null;
}
