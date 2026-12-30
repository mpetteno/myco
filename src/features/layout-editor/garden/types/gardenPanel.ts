/* The side panels and sheets the garden editor can show, one at a time. */

const gardenPanels = [
  'settings',
  'summary',
  'bed-summary',
  'advice',
  'add-bed',
  'add-composter',
  'composter',
  'rename-bed',
  'more',
] as const;

export type GardenPanel = (typeof gardenPanels)[number];
