import { createElement } from 'react';

import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import { CatalogueBrowsingContext } from '@/features/catalogue/hooks/catalogueBrowsingContext';
import { useCatalogueSections } from '@/features/catalogue/hooks/useCatalogueSections';
import { ReferenceCataloguePanel } from '@/features/catalogue/reference/components/ReferenceCataloguePanel';
import { GardenCreateForm } from '@/features/gardens/components/GardenCreateForm';
import type { NewGarden } from '@/features/gardens/types/newGarden';
import { useSave } from '@/shared/hooks/useSave';

export { ReferenceCataloguePanel };

export { GardenLocationForm } from '@/features/gardens/components/GardenLocationForm';
export { SeasonalGuidance } from '@/features/catalogue/seasonal-guidance/components/SeasonalGuidance';
export { I18nProvider } from '@/shared/i18n/I18nProvider';
export { WorkspaceNavigationProvider } from '@/shared/navigation/WorkspaceNavigationProvider';
export * as gardenErrors from '@/features/gardens/api/gardenErrors';
export { toDataError } from '@/shared/errors/dataError';

/** The form for a new garden with the creation's save that the garden list owns in the app: `onCreate` sends it. */
export function CreateFormWithSave({ onCreate }: { onCreate: (document: GardenDocument) => Promise<unknown> }) {
  const create = useSave<NewGarden, void>({
    name: 'garden creation',
    save: async ({ document }) => {
      await onCreate(document);
    },
  });
  return createElement(GardenCreateForm, { create });
}

/** The cultivars with the catalogue page's trail, which shows a cultivar's page in their place. */
export function CultivarSection() {
  const { browsing } = useCatalogueSections(undefined);
  return createElement(
    CatalogueBrowsingContext,
    { value: browsing },
    createElement(ReferenceCataloguePanel, { section: 'plant_cultivars' }),
  );
}
