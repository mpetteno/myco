/*
 * The seed mixture form while it is open, on the catalogue's form hook: the name, notes and
 * components as edited, and the save, which answers the mixture as saved, so the next save
 * starts from its version even when the mixtures cannot be read again.
 * See docs/catalogues.md, "Seed mixtures".
 */

import type { Catalogue } from '@/domain/catalogue/catalogue';
import { validateSeedMixture } from '@/domain/catalogue/seedMixture';
import type { SeedMixture, SeedMixtureComponent, SeedMixtureDetails } from '@/domain/catalogue/seedMixture';
import { useCatalogueForm } from '@/features/catalogue/hooks/useCatalogueForm';
import type { CatalogueForm } from '@/features/catalogue/hooks/useCatalogueForm';
import { saveSeedMixture } from '@/features/catalogue/seed-mixtures/api/seedMixtureRepository';
import { validationError } from '@/shared/errors/dataError';

export type SeedMixtureFormOptions = {
  readonly catalogue: Catalogue;
  readonly current: SeedMixture | undefined;
  readonly readOnly: boolean;
  readonly onSaved: (mixture: SeedMixture) => void;
  readonly onCancel: () => void;
};

export type SeedMixtureForm = CatalogueForm<SeedMixtureDetails, SeedMixture> & {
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
}: SeedMixtureFormOptions): SeedMixtureForm {
  const form = useCatalogueForm({
    name: 'seed mixture',
    current,
    initial: (): SeedMixtureDetails => ({
      name: current?.name ?? '',
      notes: current?.notes ?? '',
      components: current
        ? structuredClone(current.components)
        : [{ cropId: catalogue.plants[0]?.id ?? '', cultivarId: null, percentage: 100 }],
    }),
    details: ({ name, notes, components }) => ({ name, notes, components }),
    check: (details) => validationError((t) => validateSeedMixture(details, t)),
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
