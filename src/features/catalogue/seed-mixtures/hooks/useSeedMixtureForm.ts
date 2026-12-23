/*
 * The seed mixture form while it is open, on the catalogue's form hook: the name, notes and
 * components as edited, and the save, which answers the mixture as saved, so the next save
 * starts from its version even when the mixtures cannot be read again.
 * See docs/catalogues.md, "Seed mixtures".
 */

import type { PlantCatalogue } from '@/domain/catalogue/catalogue';
import { validateSeedMixture } from '@/domain/catalogue/seedMixture';
import type { SeedMixture, SeedMixtureComponent, SeedMixtureDetails } from '@/domain/catalogue/seedMixture';
import { useCatalogueForm } from '@/features/catalogue/hooks/useCatalogueForm';
import type { CatalogueForm } from '@/features/catalogue/hooks/useCatalogueForm';
import { saveSeedMixture } from '@/features/catalogue/seed-mixtures/api/seedMixtureRepository';
import { invalidError } from '@/shared/errors/dataError';

export type SeedMixtureFormOptions = {
  readonly catalogue: PlantCatalogue;
  readonly current: SeedMixture | undefined;
  readonly readOnly: boolean;
  readonly onSaved: (mixture: SeedMixture) => void;
  readonly onCancel: () => void;
};

export type SeedMixtureFormState = CatalogueForm<SeedMixtureDetails, SeedMixture> & {
  /** Changes the component at `index`. */
  readonly update: (index: number, values: Partial<SeedMixtureComponent>) => void;
};

/** The edited seed mixture and its save. */
export function useSeedMixtureForm({
  catalogue,
  current,
  readOnly,
  onSaved,
  onCancel,
}: SeedMixtureFormOptions): SeedMixtureFormState {
  const form = useCatalogueForm({
    name: 'seed mixture',
    current,
    initial: (entry): SeedMixtureDetails => ({
      name: entry?.name ?? '',
      notes: entry?.notes ?? '',
      components: entry
        ? structuredClone(entry.components)
        : [{ cropId: catalogue.crops[0]?.id ?? '', cultivarId: null, percentage: 100 }],
    }),
    details: ({ name, notes, components }) => ({ name, notes, components }),
    check: (details) => invalidError(validateSeedMixture(details)),
    save: saveSeedMixture,
    readOnly,
    onDiscard: onCancel,
    onSaved,
  });
  function update(index: number, values: Partial<SeedMixtureComponent>) {
    form.change({
      components: form.fields.components.map((item, at) => (at === index ? { ...item, ...values } : item)),
    });
  }
  return { ...form, update };
}
