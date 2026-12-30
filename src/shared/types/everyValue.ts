/*
 * A list of the values of a type, checked both ways where it is written: a value the type does
 * not have is refused, and so is a list that leaves one out, whose error names what is missing.
 * A select's list of choices is written this way, so a value added to the type is not left out.
 */

/** `everyValue<T>()(list)` is `list`, once it holds every value of `T` and nothing else. */
export const everyValue =
  <T extends string>() =>
  <const List extends readonly T[]>(
    list: List & ([T] extends [List[number]] ? unknown : { readonly missing: Exclude<T, List[number]> }),
  ): List =>
    list;
