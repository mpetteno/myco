import { createElement } from 'react';

import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import * as gardenErrors from '@/features/gardens/api/gardenErrors';
import { GardenCreateForm } from '@/features/gardens/components/GardenCreateForm';
import type { NewGarden } from '@/features/gardens/types/newGarden';
import { useSave } from '@/shared/hooks/useSave';

export { ReferenceCataloguePanel } from '@/features/catalogue/reference/components/ReferenceCataloguePanel';

export { GardenLocationForm } from '@/features/gardens/components/GardenLocationForm';
export { SeasonalGuidance } from '@/features/catalogue/seasonal-guidance/components/SeasonalGuidance';
export { I18nProvider } from '@/shared/i18n/I18nProvider';
export { WorkspaceNavigationProvider } from '@/shared/navigation/WorkspaceNavigationProvider';
export { gardenErrors };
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
