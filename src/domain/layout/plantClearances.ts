/*
 * The clearances of a row area: the least distance in cm from each edge to the centre of a
 * plant. Sides follow the bed's axes, not the rows. A side without a value takes the border
 * distance of its crops; a value is on the 5 cm grid, from 0 up, as in the database.
 * See docs/areas.md, "Editor".
 */

import type { Message, TranslationKey } from '@/shared/i18n/i18n';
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

/** What the clearances of a row depend on: its own values and the distance its crops give a side without one. */
export type ClearanceSettings = { readonly clearancesCm?: PlantClearances; readonly defaultClearanceCm: number };

export function clearancesOrDefault(area: ClearanceSettings): Record<ClearanceSide, number> {
  const side = (name: ClearanceSide): number => area.clearancesCm?.[name] ?? area.defaultClearanceCm;
  return { top: side('top'), right: side('right'), bottom: side('bottom'), left: side('left') };
}

/** Whether an area may keep its plants this far from an edge: 0 puts them on the edge itself. */
export const validClearance = (cm: number): boolean => isOnGridCm(cm) && cm >= 0;

export function validateClearances(area: Pick<ClearanceSettings, 'clearancesCm'>): Message | null {
  if (area.clearancesCm === undefined) return null;
  const values = area.clearancesCm;
  if (
    !values ||
    typeof values !== 'object' ||
    Array.isArray(values) ||
    Object.keys(values).some((key) => !isOneOf(clearanceSides, key)) ||
    Object.values(values).some((value) => !validClearance(value))
  )
    return { key: 'planting.validation.clearances' };
  return null;
}
