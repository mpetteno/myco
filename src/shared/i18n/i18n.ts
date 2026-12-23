/*
 * The languages of the interface and the function that writes a message. A message a language
 * lacks is shown in English, a regional locale uses its parent ('it-IT' reads 'it'), and {name} takes the value
 * passed for it: a text as it is, a number as the language writes it. {count:plant|plants} is the first word
 * when `count` is one and the second otherwise. See docs/localization.md, "Fixed frontend messages".
 */

import { en } from './en';
import { it } from './it';

export type TranslationKey = keyof typeof en;

export type Messages = Partial<Record<TranslationKey, string>>;

/** The messages of each language, by its locale. */
export type MessageTables = Record<string, Messages>;

export type Translator = (key: TranslationKey, values?: Record<string, string | number>) => string;

/** The values a message is worded with; a value may be another message, worded first. */
export type MessageValues = Readonly<Record<string, string | number | Message>>;

/** What to tell the reader, kept until it is shown: the key of its message and the values that word it. */
export type Message = { readonly key: TranslationKey; readonly values?: MessageValues };

export const messageTables: MessageTables = { en, it };

// The decimals a number of a message keeps: those of the finest measure the app stores, a seed mixture's share.
const MESSAGE_DECIMALS = 6;

// {name}, or {name:one|other}: the word that goes with a count.
const placeholders = /\{(\w+)(?::([^|{}]*)\|([^|{}]*))?\}/g;

/** The language in use and the function that writes its messages. */
export type I18n = { locale: string; t: Translator };

/** English whatever the reader's language: the default of code that writes text kept in a record, and the text an error keeps for the log. */
export const english = createI18n('en').t;

/** A message in the reader's language, the messages it holds worded first. */
export function messageText(t: Translator, { key, values }: Message): string {
  if (!values) return t(key);
  return t(
    key,
    Object.fromEntries(
      Object.entries(values).map(([name, value]) => [name, typeof value === 'object' ? messageText(t, value) : value]),
    ),
  );
}

/** Whether two messages say the same thing: the same key with the same values, nested ones included. */
export function sameMessage(first: Message | null, second: Message | null): boolean {
  if (!first || !second) return first === second;
  const values = Object.entries(first.values ?? {});
  const others = second.values ?? {};
  return (
    first.key === second.key &&
    values.length === Object.keys(others).length &&
    values.every(([name, value]) => {
      const other = others[name];
      return typeof value === 'object' && typeof other === 'object' ? sameMessage(value, other) : value === other;
    })
  );
}

export function createI18n(requestedLocale: string, messages: MessageTables = messageTables): I18n {
  let locale = 'en';
  try {
    let candidate = Intl.getCanonicalLocales(requestedLocale)[0] ?? 'en';
    while (candidate) {
      const match = Object.keys(messages).find((key) => key.toLowerCase() === candidate.toLowerCase());
      if (match) {
        locale = match;
        break;
      }
      candidate = candidate.split('-').slice(0, -1).join('-');
    }
  } catch {
    /* Invalid or unsupported locales use English. */
  }
  const numbers = new Intl.NumberFormat(locale, { maximumFractionDigits: MESSAGE_DECIMALS }),
    plurals = new Intl.PluralRules(locale);
  const t: Translator = (key, values = {}) =>
    (messages[locale]?.[key] ?? en[key]).replace(
      placeholders,
      (placeholder, name: string, one: string | undefined, other: string | undefined) => {
        if (!Object.hasOwn(values, name)) return placeholder;
        const value = values[name];
        if (one !== undefined && other !== undefined)
          return typeof value === 'number' && plurals.select(value) === 'one' ? one : other;
        return typeof value === 'number' ? numbers.format(value) : value;
      },
    );
  return { locale, t };
}
