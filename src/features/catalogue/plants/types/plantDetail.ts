/* The family, crop or cultivar a plant detail page shows, and the entries beside it. */

const plantEntryKinds = ['family', 'crop'] as const;

/** An entry of the plant catalogue that a form of its own saves: a family or a crop. */
export type PlantEntryKind = (typeof plantEntryKinds)[number];

export type PlantDetailTarget = ({ kind: PlantEntryKind } | { kind: 'cultivar'; cropId: string }) & {
  id: string;
  name: string;
  version?: number;
};

/** A plant's page: the entry it shows and the entries beside it, for its Previous and Next. */
export type PlantPage = {
  readonly target: PlantDetailTarget;
  readonly siblings: readonly PlantDetailTarget[];
};
