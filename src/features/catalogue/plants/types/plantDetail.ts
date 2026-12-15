/* The family, crop or cultivar a plant detail page shows, and what the page is opened with. */

import type { Catalogue } from '@/domain/catalogue/catalogue';

export type PlantDetailTarget = ({ kind: 'family' | 'crop' } | { kind: 'cultivar'; cropId: string }) & {
  id: string;
  name: string;
  version?: number;
};

export type PlantDetailProps = {
  userId: string;
  initial: PlantDetailTarget;
  siblings: readonly PlantDetailTarget[];
  catalogue?: Catalogue;
  onBack: () => void;
  onEditingChange?: (editing: boolean) => void;
};
