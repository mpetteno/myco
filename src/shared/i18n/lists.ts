/*
 * A list as a person reads it in their language: "straw, hay and leaves". Every list the app
 * writes with the words of a language is made here, and no other file builds an
 * `Intl.ListFormat`.
 */

// How the items are joined: with "and" before the last one, or side by side, as amounts are.
const listStyles = ['conjunction', 'unit'] as const;

/** How the items of a list are joined: with "and" before the last one, or side by side, as amounts are. */
export type ListStyle = (typeof listStyles)[number];

// One formatter for each language and style: making one is slow, and a summary writes many lists.
const formats = new Map<string, Intl.ListFormat>();

/**
 * The items as one list in the language `locale`: "a, b and c", or side by side with the style
 * `unit`. One item is written as it is, and no item gives an empty text.
 */
export function formatList(items: Iterable<string>, locale: string, style: ListStyle = 'conjunction'): string {
  const key = `${locale} ${style}`;
  let format = formats.get(key);
  if (!format) {
    format = new Intl.ListFormat(locale, { type: style });
    formats.set(key, format);
  }
  return format.format(items);
}
