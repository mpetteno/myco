import { writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';

import { cleanupModules, loadModule, moduleDirectory as directory } from '../../support/loader.mjs';

const repository = join(directory, 'repository.mjs');

writeFileSync(
  repository,
  `import { GardenStorageError } from ${JSON.stringify(resolve('src/shared/errors/gardenErrors.ts'))};
export const removeMulchType = async (current) => {
  const fixture = globalThis.__mulchFixture;
  fixture.removals.push(current);
  if (fixture.removeError) throw new GardenStorageError('Removal failed', { translationKey: fixture.removeError === '42501' ? 'catalogue.removalAdminOnly' : 'catalogue.removalStale' });
  await fixture.remove?.();
  fixture.data = { ...fixture.data, types: fixture.data.types.filter(item => item.id !== current.id) };
};
export const loadMulchCatalogue = async () => {
  const fixture = globalThis.__mulchFixture;
  if (fixture.loadError) throw fixture.loadError;
  return fixture.data;
};
export const saveMulchType = async (details, current) => {
  const fixture = globalThis.__mulchFixture;
  fixture.writes.push({ details, current });
  await fixture.save();
  return { id: current?.id ?? 'new-mulch', version: (current?.version ?? 0) + 1,
    ...details, name: details.name.trim(), notes: details.notes.trim() };
};`,
);

export const loadPanel = () =>
  loadModule('src/features/catalogue/mulch-materials/components/MulchCataloguePanel.tsx', 'panel', {
    plugins: [
      {
        name: 'mulch-fixtures',
        enforce: 'pre',
        resolveId(source) {
          if (source.endsWith('/mulchCatalogueRepository')) return repository;
        },
      },
    ],
    external: ['react', 'react-dom', 'react/jsx-runtime'],
  });

export const cleanupPanel = cleanupModules;
