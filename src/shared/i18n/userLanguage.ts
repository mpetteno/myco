/*
 * The interface languages an account can choose: English, Italian, or 'system' for the language
 * of the browser. A stored value that is none of these reads as 'system'.
 * See docs/localization.md, "Shipped interface languages".
 */

import { isOneOf } from '@/shared/types/isOneOf';

export const interfaceLanguages = ['system', 'en', 'it'] as const;
export type InterfaceLanguage = (typeof interfaceLanguages)[number];

export const parseInterfaceLanguage = (value: unknown): InterfaceLanguage =>
  isOneOf(interfaceLanguages, value) ? value : 'system';
