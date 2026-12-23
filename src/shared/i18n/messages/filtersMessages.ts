/* Messages of the filter sheet of a phone and the button that opens it. */

export const filtersMessages = {
  'filters.title': 'Filters',
  'filters.active': 'Filters ({count})',
  'filters.apply': 'Apply filters',
  'filters.clear': 'Clear filters',
} as const;

export const italianFiltersMessages: Record<keyof typeof filtersMessages, string> = {
  'filters.title': 'Filtri',
  'filters.active': 'Filtri ({count})',
  'filters.apply': 'Applica filtri',
  'filters.clear': 'Azzera filtri',
};
