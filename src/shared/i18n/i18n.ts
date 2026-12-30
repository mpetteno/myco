/*
 * The languages of the interface and the function that writes a message. A message a language
 * lacks is shown in English, a regional locale uses its parent ('it-IT' reads 'it'), and {name} takes the value
 * passed for it: a text as it is, a number or a day as the language writes it. {count:plant|plants} is the first word
 * when `count` is one and the second otherwise; a word may hold a {name} of its own, so the number is said only where
 * it reads well ({days:day|{days} days}). See docs/localization.md, "Fixed frontend messages".
 */

import { formatDay } from '@/shared/units/days';

import { en } from './en';
import { it } from './it';

export type TranslationKey = keyof typeof en;

export type Messages = Partial<Record<TranslationKey, string>>;

/** The messages of each language, by its locale. */
export type MessageTables = Record<string, Messages>;

/** A day a message names. */
export type NamedDay = { readonly day: string };

export type Translator = (key: TranslationKey, values?: Record<string, string | number | NamedDay>) => string;

/** The name of a catalogue entry as saved data holds it. The catalogue's text words it in the reader's language. */
export type EntryName = {
  readonly entity: string;
  readonly id: string;
  readonly version: number;
  readonly name: string;
};

/** The values a message is worded with; a value may be another message, or an entry's name, worded first. */
export type MessageValues = Readonly<Record<string, string | number | NamedDay | Message | EntryName>>;

/** What to tell the reader, kept until it is shown: the key of its message and the values that word it. */
export type Message = { readonly key: TranslationKey; readonly values?: MessageValues };

export const messageTables: MessageTables = { en, it };

// The decimals a number of a message keeps: those of the finest measure the app stores, a seed mixture's share.
const MESSAGE_DECIMALS = 6;

// {name}, or {name:one|other}: the word that goes with a count, which may hold a {name} of its own.
const placeholders = /\{(\w+)(?::((?:[^|{}]|\{\w+\})*)\|((?:[^|{}]|\{\w+\})*))?\}/g;

/** The language in use and the function that writes its messages. */
export type I18n = { locale: string; t: Translator };

/** English whatever the reader's language: the default of code that writes text kept in a record, and the text an error keeps for the log. */
export const english = createI18n('en').t;

/**
 * A message in the reader's language, the messages it holds worded first. `nameOf` words the names of
 * catalogue entries (`useCatalogueText().entry`); without it they read as they are saved.
 */
export function messageText(
  t: Translator,
  { key, values }: Message,
  nameOf: (entry: EntryName) => string = ({ name }) => name,
): string {
  if (!values) return t(key);
  const worded = (value: MessageValues[string]) => {
    if (typeof value !== 'object' || 'day' in value) return value;
    return 'key' in value ? messageText(t, value, nameOf) : nameOf(value);
  };
  return t(key, Object.fromEntries(Object.entries(values).map(([name, value]) => [name, worded(value)])));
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
      if (typeof value !== 'object' || typeof other !== 'object') return value === other;
      if ('day' in value || 'day' in other) return 'day' in value && 'day' in other && value.day === other.day;
      if ('key' in value && 'key' in other) return sameMessage(value, other);
      return !('key' in value) && !('key' in other) && sameEntry(value, other);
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
  const t: Translator = (key, values = {}) => {
    // The text with its values put in. Only the message is read for {name}, never a value put in.
    const filled = (text: string): string =>
      text.replace(placeholders, (placeholder, name: string, one: string | undefined, other: string | undefined) => {
        if (!Object.hasOwn(values, name)) return placeholder;
        const value = values[name];
        if (one !== undefined && other !== undefined)
          return filled(typeof value === 'number' && plurals.select(value) === 'one' ? one : other);
        if (typeof value === 'object') return formatDay(value.day, locale);
        return typeof value === 'number' ? numbers.format(value) : value;
      });
    return filled(messages[locale]?.[key] ?? en[key]);
  };
  return { locale, t };
}

function sameEntry(first: EntryName, second: EntryName): boolean {
  return (
    first.entity === second.entity &&
    first.id === second.id &&
    first.version === second.version &&
    first.name === second.name
  );
}
