/*
 * The look of each mulch material of the catalogue, for the drawings and the estimates: read with
 * the catalogue's own query of the mulch tables, so it is asked for once and follows a material
 * saved in the catalogue. A layer's copy of its material has no look. See docs/mulch.md, "The
 * colour of an area" and "Quantity estimates".
 */

import { useQuery } from '@tanstack/react-query';

import { materialLooks } from '@/domain/catalogue/mulchCatalogue';
import type { MaterialLooks } from '@/domain/catalogue/mulchCatalogue';
import { mulchRead } from '@/features/catalogue/api/queries';

// What a screen has while the catalogue is read, or cannot be: every material counts as `other`.
const noLooks: MaterialLooks = new Map();

/**
 * The looks of the catalogue's materials by their id, the same value until the catalogue is read
 * again; with `enabled` false nothing is read. None until the catalogue has answered.
 */
export function useMaterialLooks({ enabled = true }: { enabled?: boolean } = {}): MaterialLooks {
  // The store keeps what `select` made for as long as the rows are the same, so a drawing is not painted again for nothing.
  const { data } = useQuery({ ...mulchRead.rows, select: materialLooks, enabled });
  return data ?? noLooks;
}
