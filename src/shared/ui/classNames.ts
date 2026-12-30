/*
 * Class lists that set a colour and are needed in several places, each named once.
 * A paragraph of secondary, error or success text is a component instead: Hint,
 * ErrorText, SuccessText. tests/architecture/styling.test.mjs refuses a list that
 * sets a colour and is written out three times.
 */

/** Secondary text. */
export const mutedText = 'text-stone-600 dark:text-stone-400';

/** Secondary text, one step lighter in the dark theme. */
export const subduedText = 'text-stone-600 dark:text-stone-300';

/** The smallest secondary text. */
export const faintText = 'text-xs text-stone-600 dark:text-stone-400';

/** Text that asks for attention without being an error. */
export const warningText = 'text-amber-800 dark:text-amber-300';

/** A link to the source of what the catalogue says. */
export const sourceLink = 'text-sm font-medium text-green-800 underline dark:text-green-400';

/** The colour of an error, for text that is not a paragraph of its own. */
export const dangerText = 'text-red-700 dark:text-red-400';

/** The ground of a card that stands out from the page. */
export const raisedGround = 'bg-white dark:bg-stone-900';

/** A bordered group of fields. */
export const fieldGroup = 'space-y-3 rounded-lg border border-stone-200 p-3 dark:border-stone-700';

/** A bordered block of details in small text. */
export const detailCard = 'space-y-2 rounded-lg border border-stone-200 p-3 text-sm dark:border-stone-700';

/** The colours of the card of work that is done. */
export const doneColours = 'border-green-300 bg-green-100 dark:border-green-800 dark:bg-green-900';

/** A block of details about work that is done. */
export const doneCard = `space-y-2 rounded-lg border p-3 text-sm ${doneColours}`;

/** A bordered card with rounder corners. */
export const outlinedCard = 'rounded-xl border border-stone-200 p-3 dark:border-stone-700';

/** A tinted block that sums something up. */
export const summaryBox = 'space-y-2 rounded-lg bg-stone-50 p-3 dark:bg-stone-950';

/** A section set off from what is above it by a line. */
export const dividedSection = 'space-y-3 border-t border-stone-200 pt-3 dark:border-stone-700';

/** A list whose entries are set apart by lines. */
export const dividedList = 'divide-y divide-stone-200 dark:divide-stone-700';

/** The bar of tools along the bottom of an editor, clear of the phone's home indicator. */
export const bottomBar =
  'shrink-0 border-t border-stone-200 bg-white px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:px-4 dark:border-stone-800 dark:bg-stone-900';

/**
 * The box of a kit field, without its height and side padding. The outline is dark enough to
 * be told from the page in both themes; tests/ui/shared/theme.test.mjs measures it.
 */
export const fieldBox =
  'min-w-0 rounded-lg border border-stone-500 bg-white py-2 text-base outline-none focus-visible:border-green-600 focus-visible:ring-2 focus-visible:ring-green-600/30 aria-invalid:border-red-600 dark:bg-stone-950 dark:aria-invalid:border-red-400';

/** The box of a select: a field with the arrow of `form-select`, a hover outline and a disabled look. */
export const selectBox = `form-select cursor-pointer pl-3 shadow-xs hover:border-stone-700 disabled:cursor-not-allowed disabled:opacity-55 dark:hover:border-stone-300 ${fieldBox}`;

/** A date, text or select control written without one of the field components: a field's box, one step lower. */
export const plainInput = `block min-h-11 w-full px-2 ${fieldBox}`;

/** A square button at least as large as a fingertip, for an icon or a short word: the calendar panel's refresh, full calendar and filters. */
export const squareButton =
  'min-h-11 min-w-11 shrink-0 cursor-pointer rounded-lg border border-stone-300 px-2 text-sm focus-visible:outline-2 focus-visible:outline-green-600 disabled:opacity-40 dark:border-stone-700';
