/* The side panels and sheets the garden editor can show, one at a time. */

export type GardenPanel =
  | 'settings'
  | 'summary'
  | 'bed-summary'
  | 'advice'
  | 'add-bed'
  | 'add-composter'
  | 'composter'
  | 'rename-bed'
  | 'more';
