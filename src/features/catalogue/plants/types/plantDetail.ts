/* The family, crop or cultivar a plant detail page shows, and the entries beside it. */

export type PlantDetailTarget = ({ kind: 'family' | 'crop' } | { kind: 'cultivar'; cropId: string }) & {
  id: string;
  name: string;
  version?: number;
};

/** A plant's page: the entry it shows and the entries beside it, for its Previous and Next. */
export type PlantPage = {
  readonly target: PlantDetailTarget;
  readonly siblings: readonly PlantDetailTarget[];
};
