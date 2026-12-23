/*
 * How a text is compared with what a person types to find it: Help and the crop field search alike.
 */

/** Lower case, without accents, with every run of other characters than letters and digits as one space. */
export function searchText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/** The words of a search. A text is found when it holds every one of them, in any order. */
export const searchWords = (query: string): string[] => searchText(query).split(' ').filter(Boolean);
