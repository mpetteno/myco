/*
 * The letters that tell the crops of a mixed pattern apart, in the fields, the messages and the
 * example of the sequence. See docs/mixed-crop-planting.md, "Controls and draft behavior".
 */

const FIRST_LETTER = 'A'.charCodeAt(0);

/** The letter a crop of a mixed pattern goes by, from its place counted from 0: A, B, up to H. */
export const cropLetter = (index: number): string => String.fromCharCode(FIRST_LETTER + index);
