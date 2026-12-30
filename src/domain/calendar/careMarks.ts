/*
 * Care put aside in a garden: a care its people do not follow for a crop, and an occurrence they
 * skip. The care that is due is worked out and never stored; these choices are, each under an id
 * the app gives it, and taking one back removes it. See docs/activities.md, "Care after planting".
 */

/** The most marks one request sets; more go in further requests. */
export const MAX_CARE_MARKS_PER_REQUEST = 500;

/** The values a mark's kind can take. */
export const careMarkKinds = ['skipped', 'not_followed'] as const;

// A care for a crop: the care rule as first written, whatever version of it the crop follows.
type CareOfCrop = { readonly id: string; readonly ruleId: string; readonly cropId: string };

/** A care the garden does not follow for a crop. */
export type CareNotFollowed = CareOfCrop & { readonly kind: 'not_followed' };

/** One occurrence skipped: its bed, the areas of it, and the day it counts as dealt with. */
export type CareSkipped = CareOfCrop & {
  readonly kind: 'skipped';
  readonly bedId: string;
  readonly areaIds: readonly string[];
  readonly day: string;
};

/** A choice to set, under the id it will keep. */
export type CareMarkToSet = CareNotFollowed | CareSkipped;

/** A choice before the app gives it its id. */
export type NewCareMark = Omit<CareNotFollowed, 'id'> | Omit<CareSkipped, 'id'>;

/** A choice a garden holds. */
export type CareMark = CareMarkToSet & { readonly gardenId: string };
