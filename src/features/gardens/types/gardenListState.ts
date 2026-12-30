/*
 * What the garden list over the screens shows. The app's shell keeps it and the list is told it,
 * so the two name the same views.
 */

const gardenListViews = ['gardens', 'newGarden'] as const;

/** What the open garden list shows: the gardens, or the form for a new one. */
export type GardenListView = (typeof gardenListViews)[number];

/** The garden list over the screens: closed, or open on one of its views. */
export type GardenListState = GardenListView | 'closed';
