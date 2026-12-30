/* What the parts of the seasonal guidance share: its settings sections, its crops and its filters. */

import type { CalendarActivity } from '@/domain/catalogue/referenceOptions';
import type { PlantCalendarEntry } from '@/domain/catalogue/referenceTables';

const calendarSections = ['calendar_profiles', 'calendar_coverage'] as const;

/** The calendar settings an administrator opens from the seasonal guidance. */
export type CalendarSection = (typeof calendarSections)[number];

/** A crop, or one of its cultivars with entries of its own, and its calendar entries that match the filters. */
export type CalendarOwner = {
  readonly cropId: string;
  readonly cultivarId?: string;
  /** The crop's name, followed by the cultivar's for a cultivar. */
  readonly name: string;
  readonly entries: readonly PlantCalendarEntry[];
};

/** What the list of crops is filtered by. */
export type SeasonalFilterValues = {
  /** The month shown, 1 to 12, when the view is monthly. */
  readonly month: number;
  /** Whether the whole year is shown rather than one month. */
  readonly annual: boolean;
  readonly search: string;
  /** One activity, or empty for every activity. */
  readonly activity: CalendarActivity | '';
  /** Whether only crops planted in the garden are shown. */
  readonly gardenOnly: boolean;
};

/** A change of some of the filters; the others stay. */
export type SeasonalFilterChange = (change: Partial<SeasonalFilterValues>) => void;
