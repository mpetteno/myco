/* What the parts of the growing calendar share: its settings sections, its crops and its filters. */

import type { PlantCalendarEntry } from '@/domain/catalogue/referenceModel';

/** The calendar settings an administrator opens from the growing calendar. */
export type CalendarSection = 'calendar_profiles' | 'calendar_coverage';

/** A crop, or one of its cultivars with entries of its own, and its calendar entries that match the filters. */
export type CalendarOwner = {
  readonly cropId: string;
  readonly cultivarId?: string;
  /** The crop's name, followed by the cultivar's for a cultivar. */
  readonly name: string;
  readonly entries: readonly PlantCalendarEntry[];
};

/** What the growing calendar list is filtered by. */
export type CalendarFilterValues = {
  /** The month shown, 1 to 12, when the view is monthly. */
  readonly month: number;
  /** Whether the whole year is shown rather than one month. */
  readonly annual: boolean;
  readonly search: string;
  /** One activity, or empty for every activity. */
  readonly activity: string;
  /** Whether only crops planted in the garden are shown. */
  readonly gardenOnly: boolean;
};

/** The calendar filters and their setters. */
export type CalendarFilters = CalendarFilterValues & {
  readonly setMonth: (month: number) => void;
  readonly setAnnual: (annual: boolean) => void;
  readonly setSearch: (search: string) => void;
  readonly setActivity: (activity: string) => void;
  readonly setGardenOnly: (gardenOnly: boolean) => void;
};
