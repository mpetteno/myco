/* The family, crop or cultivar a plant detail page shows, and what the page is opened with. */

export type PlantDetailTarget = ({ kind: 'family' | 'crop' } | { kind: 'cultivar'; cropId: string }) & {
  id: string;
  name: string;
  version?: number;
};

export type PlantDetailProps = {
  initial: PlantDetailTarget;
  siblings: readonly PlantDetailTarget[];
  onBack: () => void;
};
