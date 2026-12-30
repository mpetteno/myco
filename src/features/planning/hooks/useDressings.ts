/*
 * The base dressing of each row of the plan that feeds the ground. It reads the materials and the
 * crops of the catalogue, and the garden's work and records for what was spread before; a row whose
 * ground has crops to feed gets no dressing until all of them are read, so nothing goes on the
 * calendar with amounts missing. What was spread before comes from useDressingHistory.ts, once for
 * each day the rows are planned on.
 */

import type { DraftActivity } from '@/domain/activities/draftActivities';
import { dressingPlan, feedsCrops } from '@/domain/activities/dressingPlan';
import type { DressingPlan, DressingSources } from '@/domain/activities/dressingPlan';
import type { AmendmentScope } from '@/domain/activities/preparationAmendments';
import { amendmentMaterials, suggestsDose } from '@/domain/catalogue/baseDressing';
import type { DressingMaterial } from '@/domain/catalogue/baseDressing';
import { materialName } from '@/features/calendar/utils/amendmentText';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { useProductCatalogue } from '@/features/catalogue/products/hooks/useProductCatalogue';
import type { PlanningReferences } from '@/features/planning/hooks/usePlanningReferences';

import { daysText, useDressingHistory } from './useDressingHistory';

/** The dressings of the plan's rows, and the reads they are worked out from. */
export type Dressings = {
  /** By the id of the row; a row with crops to feed has none until everything is read. */
  readonly plans: ReadonlyMap<string, DressingPlan>;
  readonly failed: boolean;
  /** Reads again what could not be read. */
  readonly retry: () => void;
};

type DressedRows = {
  readonly gardenId: string;
  readonly rows: readonly DraftActivity[];
  readonly scopes: ReadonlyMap<string, AmendmentScope>;
  readonly today: string;
};

/** Works out the dressing of each row in `scopes`. */
export function useDressings({ gardenId, rows, scopes, today }: DressedRows, reference: PlanningReferences): Dressings {
  const enabled = [...scopes.values()].some(feedsCrops);
  const display = useCatalogueText();
  const { catalogue, loadFailed: catalogueFailed, retry: readCatalogue } = useProductCatalogue({ enabled });
  const history = useDressingHistory(gardenId, daysText(dressedDays(rows, scopes, today)), { enabled });
  const { references } = reference;
  // What the advice for a row reads whatever its day; nothing until the catalogue is read.
  const lasting = catalogue &&
    references && {
      materials: amendmentMaterials(catalogue).filter(suggestsDose),
      rates: catalogue.rates,
      references,
      nameOf: (material: DressingMaterial) => materialName(material, display),
    };

  const plans = new Map(
    rows.flatMap((row) => {
      const scope = scopes.get(row.id);
      if (!scope) return [];
      const day = row.plannedDate || today;
      const ground = history.byDay.get(day);
      const sources: DressingSources | undefined =
        feedsCrops(scope) && lasting && ground ? { ...lasting, history: ground, day } : undefined;
      const known = !!sources || !feedsCrops(scope);
      return known ? [[row.id, dressingPlan(scope, sources, row.amendments)] as const] : [];
    }),
  );

  return {
    plans,
    failed: catalogueFailed || reference.loadFailed || history.failed,
    retry: () => {
      if (catalogueFailed) readCatalogue();
      if (reference.loadFailed) reference.retry();
      if (history.failed) history.retry();
    },
  };
}

// The days the rows that feed crops are planned for, today for one with no day yet.
function dressedDays(
  rows: readonly DraftActivity[],
  scopes: ReadonlyMap<string, AmendmentScope>,
  today: string,
): string[] {
  const dressed = rows.filter((row) => {
    const scope = scopes.get(row.id);
    return scope && feedsCrops(scope);
  });
  return dressed.map((row) => row.plannedDate || today);
}
