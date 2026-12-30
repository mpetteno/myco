/* A day as the screens write it in English: 'Dec 23, 2026' for '2026-12-23'. */

const format = new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

export const readableDay = (day) => format.format(new Date(`${day}T00:00:00Z`));
