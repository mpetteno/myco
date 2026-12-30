/*
 * The care to do in one garden, as its lists show it: what it is worked out from, the rows, the
 * care the garden does not follow, and the ways to put a row aside and to take that back.
 * See docs/activities.md, "Care after planting".
 */

import type { Activity } from '@/domain/activities/activities';
import type { CareAdviceRow, CareNotFollowedRow, CarePlace, CareRow } from '@/domain/calendar/careDue';
import type { CareActivityToAdd } from '@/domain/calendar/careWork';
import type { Crop } from '@/domain/catalogue/catalogue';
import type { GardenLocation } from '@/domain/gardens/gardenLocation';
import type { Bed } from '@/domain/layout/bed';
import type { DataError } from '@/shared/errors/dataError';

/** The garden the care is worked out for. */
export type CareGarden = {
  readonly id: string;
  readonly today: string;
  /** Its beds as last recorded; none until that record is read. */
  readonly beds: readonly Bed[];
  readonly activities: readonly Activity[];
  /** Where the garden is, which says the months its crops are harvested in. */
  readonly location?: GardenLocation;
  /** The one bed, or the one area of it, whose care is listed; the whole garden when absent. */
  readonly place?: CarePlace;
};

/** The days a calendar lists care on, the first and the last: each care on its next day alone. */
export type CareDays = { readonly from: string; readonly to: string };

const careSpans = ['next', 'all'] as const;

/**
 * Which care a list shows: what is due and what comes in the next days, every care whenever it
 * comes, or the care of the days of a calendar, without the care its activities already plan.
 */
export type CareListed = (typeof careSpans)[number] | CareDays;

/** A care the garden does not follow, with the crops of the catalogue it is not followed for. */
export type CareLeftOut = CareNotFollowedRow & { readonly crops: readonly Pick<Crop, 'id' | 'name' | 'version'>[] };

const careWorkModes = ['plan', 'done', 'record'] as const;

/** What a row's dialog does: plans the care, records it as done, or records as done the care its activities plan. */
export type CareWorkMode = (typeof careWorkModes)[number];

const careRowActions = [...careWorkModes, 'skip', 'stopFollowing'] as const;

/** What a row of the list is asked to do. */
export type CareRowAction = (typeof careRowActions)[number];

/** One save of the care dialog: a care activity added, planned or done, or a planned one recorded as done. */
export type CareStep =
  | { readonly add: CareActivityToAdd; readonly done: boolean }
  | { readonly complete: Activity; readonly date: string; readonly notes: string };

/** The care to do in a garden, and what its list does. */
export type CareDue = {
  /** The garden the care is worked out for. */
  readonly garden: CareGarden;
  /** The care listed: see `CareListed`. */
  readonly rows: readonly CareRow[];
  /** The care that comes after the days a list of the next days shows; none for the other lists. */
  readonly later: readonly CareRow[];
  /** The advice the crops follow: care without days or season, which is never due. */
  readonly advice: readonly CareAdviceRow[];
  /** How many cares are to do on each day, each on its next day: today for what is due. */
  readonly counts: ReadonlyMap<string, number>;
  readonly notFollowed: readonly CareLeftOut[];
  /** There is nothing to list and nothing to say. */
  readonly empty: boolean;
  /** The care could not be worked out: the catalogue or the garden's choices were not read. */
  readonly unread: boolean;
  readonly retry: () => void;
  /** A choice is being sent. */
  readonly pending: boolean;
  /** Why the last choice was not saved. */
  readonly failure: DataError | undefined;
  /** The id of the list's heading, which takes the focus when a choice is taken back. */
  readonly headingId: string;
  /** Skips the row this time. */
  readonly skip: (row: CareRow) => void;
  /** Skips each of the rows this time, in one save that one Undo takes back. */
  readonly skipAll: (rows: readonly CareRow[]) => void;
  /** Stops following the care of the row, for each of its crops. */
  readonly stopFollowing: (row: CareRow) => void;
  readonly followAgain: (row: CareLeftOut) => void;
};
