/*
 * A sowing typed in its dialog and not saved, which comes back when the plan is read again.
 */

import type { SeedbedCrop } from '@/domain/seedbed/seedbed';

/** What was typed for a sowing not saved yet: its crop, and the number of seeds as typed. */
export type TypedSowing = { readonly crop: SeedbedCrop; readonly seeds: string };

/** Why the last save of a sowing failed. */
export type SowingFailure = {
  /** Empty when it did not fail. */
  readonly error: string;
  /** Reads the plan again, when it is out of date, and opens the sowing anew with what was typed. */
  readonly reload: ((typed: TypedSowing) => void) | undefined;
};
