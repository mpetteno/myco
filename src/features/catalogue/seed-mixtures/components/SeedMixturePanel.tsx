import { useEffect, useState } from 'react';

import type { Catalogue } from '@/domain/catalogue/catalogue';
import type { SeedMixture } from '@/domain/catalogue/seedMixture';
import { catalogueErrorMessage } from '@/features/catalogue/api/catalogueErrors';
import { removeCatalogueEntry } from '@/features/catalogue/api/catalogueRemovalRepository';
import { loadCatalogue } from '@/features/catalogue/api/catalogueRepository';
import { CatalogueDescription } from '@/features/catalogue/components/CatalogueDescription';
import { CatalogueEntryRow } from '@/features/catalogue/components/CatalogueEntryRow';
import { CatalogueRemovalDialog } from '@/features/catalogue/components/CatalogueRemovalDialog';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import { loadSeedMixtures, saveSeedMixture } from '@/features/catalogue/seed-mixtures/api/seedMixtureRepository';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { Hint } from '@/shared/ui/Hint';
import { TextField } from '@/shared/ui/TextField';

import { SeedMixtureForm } from './SeedMixtureForm';

export function SeedMixturePanel({
  userId,
  onEditingChange,
}: {
  userId: string;
  onEditingChange?: (editing: boolean) => void;
}) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const [removing, setRemoving] = useState<SeedMixture>();
  const [message, setMessage] = useState('');
  const [data, setData] = useState<{ catalogue: Catalogue; mixtures: readonly SeedMixture[] }>();
  const [editing, setEditing] = useState<{ current?: SeedMixture }>();
  const [error, setError] = useState(''),
    [search, setSearch] = useState(''),
    [attempt, setAttempt] = useState(0);
  useEffect(() => {
    onEditingChange?.(!!editing || !!removing);
    return () => onEditingChange?.(false);
  }, [editing, removing, onEditingChange]);
  useEffect(() => {
    let alive = true;
    setData(undefined);
    setError('');
    setRemoving(undefined);
    void Promise.all([loadCatalogue(userId), loadSeedMixtures()])
      .then(([catalogue, mixtures]) => {
        if (alive) setData({ catalogue, mixtures });
      })
      .catch((problem) => {
        if (alive) setError(catalogueErrorMessage(problem, t));
      });
    return () => {
      alive = false;
    };
  }, [userId, attempt]);
  if (!data)
    return (
      <div className="space-y-3">
        <p role={error ? 'alert' : 'status'}>{error || t('translation.loadingMixtures')}</p>
        {error && <Button onClick={() => setAttempt(attempt + 1)}>{t('translation.retry')}</Button>}
      </div>
    );
  const { catalogue, mixtures } = data;
  if (editing)
    return (
      <SeedMixtureForm
        readOnly={!catalogue.isAdmin}
        catalogue={catalogue}
        current={editing.current}
        onCancel={() => setEditing(undefined)}
        onSave={async (details) => {
          const id = await saveSeedMixture(details, editing.current);
          return async () => {
            const mixtures = await loadSeedMixtures();
            const saved = mixtures.find((item) => item.id === id);
            if (!saved) throw new Error(t('catalogue.mixtureUnavailable'));
            setData({ catalogue, mixtures });
            setEditing({ current: saved });
          };
        }}
      />
    );
  const name = (mixture: SeedMixture) => display.name('seed_mixtures', mixture);
  const matches = mixtures
    .filter((mixture) =>
      `${mixture.name} ${name(mixture)} ${display.field('seed_mixtures', { id: mixture.id }, 'notes', mixture.notes)}`
        .toLocaleLowerCase(locale)
        .includes(search.trim().toLocaleLowerCase(locale)),
    )
    .sort((a, b) => name(a).localeCompare(name(b), locale));
  return (
    <div className="space-y-4">
      {catalogue.isAdmin && removing && (
        <CatalogueRemovalDialog
          name={name(removing)}
          onCancel={() => setRemoving(undefined)}
          onRemove={() => removeCatalogueEntry('seed_mixture', removing)}
          onRemoved={() => {
            setData(
              (current) =>
                current && { ...current, mixtures: current.mixtures.filter((item) => item.id !== removing.id) },
            );
            setRemoving(undefined);
            setMessage(t('catalogue.removed'));
          }}
        />
      )}
      <p role="status" className="text-sm empty:hidden">
        {message}
      </p>
      <CatalogueDescription isAdmin={catalogue.isAdmin} />
      <Hint size="sm" className="leading-relaxed">
        {t('catalogue.mixtureGuidance')}
      </Hint>
      <TextField
        id="mixture-search"
        label={t('translation.searchMixtures')}
        type="search"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
      {catalogue.isAdmin && (
        <Button disabled={!catalogue.plants.length} onClick={() => setEditing({})}>
          {t('translation.addMixture')}
        </Button>
      )}
      <ul className="space-y-3">
        {matches.map((mixture) => (
          <CatalogueEntryRow
            key={mixture.id}
            title={display.name('seed_mixtures', mixture)}
            actions={
              <>
                <Button
                  variant="secondary"
                  aria-label={t(catalogue.isAdmin ? 'translation.editNamed' : 'translation.viewNamed', {
                    name: display.name('seed_mixtures', mixture),
                  })}
                  onClick={() => setEditing({ current: mixture })}
                >
                  {t(catalogue.isAdmin ? 'catalogue.edit' : 'translation.view')}
                </Button>
                {catalogue.isAdmin && (
                  <Button
                    type="button"
                    variant="danger"
                    aria-label={t('catalogue.removeNamed', { name: name(mixture) })}
                    onClick={() => setRemoving(mixture)}
                  >
                    {t('catalogue.remove')}
                  </Button>
                )}
              </>
            }
          />
        ))}
      </ul>
      {!matches.length && <p className="text-sm">{t('translation.noMixtures')}</p>}
      <Button variant="secondary" onClick={() => setAttempt(attempt + 1)}>
        {t('catalogue.refresh')}
      </Button>
    </div>
  );
}
