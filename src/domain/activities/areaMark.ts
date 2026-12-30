/*
 * The mark a saved text holds where the numbers of its work's areas go: "Mulch · Areas {#}". An
 * area is numbered by where it is in the drawing, so the numbers are kept apart from the words,
 * as data that follows the areas, and every text of a work, its title, its recap and the lines of
 * its instructions, is shown through `withAreaNumbers`. A text a person changed is saved as they
 * typed it. See docs/areas.md, "Area numbers".
 */

import type { WorkItem } from './activityWork';

/** Where a saved text takes the numbers of the areas its work names. */
export const AREA_MARK = '{#}';

/** The numbers of the areas a work names, as its texts show them: "3", "2–4, 6". None for work that names no area. */
export type AreaNumbers = string | undefined;

/** The texts of a work: its title, its recap and the lines of its instructions, as far as it has them. */
export type WorkTexts = {
  readonly title?: string;
  readonly workRecap?: string;
  readonly workItems?: readonly WorkItem[];
};

/** A saved text as it is shown: the numbers of its work's areas where its mark stands, and nothing there when it names none. */
export function withAreaNumbers(text: string, numbers: AreaNumbers): string {
  return text.replaceAll(AREA_MARK, numbers ?? '');
}

/**
 * A text written with the mark as it is saved, no longer than `cut` leaves it: itself when neither
 * it nor what it shows with `numbers` is cut. One that is too long is saved as it is shown, cut,
 * and keeps the numbers it was written with.
 */
export function markedText(text: string, numbers: AreaNumbers, cut: (text: string) => string): string {
  const shown = withAreaNumbers(text, numbers);
  return cut(shown) === shown && cut(text) === text ? text : cut(shown);
}

/** The saved texts of a work as they are shown, and as a form starts with them: each through `withAreaNumbers`. */
export function shownTexts<Texts extends WorkTexts>(saved: Texts, numbers: AreaNumbers): Texts {
  const { title, workRecap, workItems } = saved;
  return {
    ...saved,
    ...(title !== undefined && { title: withAreaNumbers(title, numbers) }),
    ...(workRecap !== undefined && { workRecap: withAreaNumbers(workRecap, numbers) }),
    ...(workItems && { workItems: workItems.map((item) => ({ ...item, text: withAreaNumbers(item.text, numbers) })) }),
  };
}

/**
 * What is saved of the texts a person was shown and may have changed. A text left as it was keeps
 * its mark: it is the one of `written`, the saved work and the one the plan writes now, that is
 * shown as what stands in the field, a line by its id. A text that was changed is saved as typed,
 * and one typed back to what the plan writes takes its mark again.
 */
export function typedTexts<Texts extends WorkTexts>(
  typed: Texts,
  numbers: AreaNumbers,
  written: readonly WorkTexts[],
): Texts {
  const { title, workRecap, workItems } = typed;
  const kept = (text: string, among: readonly (string | undefined)[]) =>
    among.find(
      (saved) => saved !== undefined && saved !== text.trim() && withAreaNumbers(saved, numbers) === text.trim(),
    ) ?? text;
  const lines = (id: string) => written.map((work) => work.workItems?.find((item) => item.id === id)?.text);
  return {
    ...typed,
    ...(title !== undefined && {
      title: kept(
        title,
        written.map((work) => work.title),
      ),
    }),
    ...(workRecap !== undefined && {
      workRecap: kept(
        workRecap,
        written.map((work) => work.workRecap),
      ),
    }),
    ...(workItems && { workItems: workItems.map((item) => ({ ...item, text: kept(item.text, lines(item.id)) })) }),
  };
}
