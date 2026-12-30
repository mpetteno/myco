import { useState } from 'react';

import type { SeedMixture } from '@/domain/catalogue/seedMixture';
import { CatalogueDescription } from '@/features/catalogue/components/CatalogueDescription';
import { CatalogueEntryRow } from '@/features/catalogue/components/CatalogueEntryRow';
import { CatalogueLoadState } from '@/features/catalogue/components/CatalogueLoadState';
import { CatalogueRefresh } from '@/features/catalogue/components/CatalogueRefresh';
import { CatalogueRemovalDialog } from '@/features/catalogue/components/CatalogueRemovalDialog';
import { useDetailFocus } from '@/features/catalogue/hooks/useDetailFocus';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { useSeedMixtures } from '@/features/catalogue/seed-mixtures/hooks/useSeedMixtures';
import type { CatalogueListView } from '@/features/catalogue/types/catalogueView';
import { searchEntries } from '@/features/catalogue/utils/catalogueList';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { Hint } from '@/shared/ui/Hint';
import { SuccessText } from '@/shared/ui/SuccessText';
import { TextField } from '@/shared/ui/TextField';

import { SeedMixtureForm } from './SeedMixtureForm';
import { SeedMixtureReading } from './SeedMixtureReading';

/** The seed mixtures: the list that a search finds, or a mixture's form. */
export function SeedMixturePanel() {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const [view, setView] = useState<CatalogueListView<{ current?: SeedMixture }>>({ kind: 'list' });
  const [removing, setRemoving] = useState<SeedMixture>();
  // What the last removal said, worded while the panel draws: a saved entry's editor says so itself.
  const [message, setMessage] = useState<TranslationKey | null>(null);
  const [search, setSearch] = useState('');
  const { data, isAdmin, error, reload, refresh } = useSeedMixtures(() => {
    setRemoving(undefined);
    setMessage(null);
  });
  const opened = view.kind === 'editor' ? (view.editor.current?.id ?? 'new') : undefined;
  const container = useDetailFocus(opened);
  if (!data) return <CatalogueLoadState loading="catalogue.loadingMixtures" error={error} onRetry={reload} />;
  const { catalogue, mixtures } = data;
  if (view.kind === 'editor' && !isAdmin && view.editor.current)
    return (
      <div ref={container}>
        <SeedMixtureReading
          catalogue={catalogue}
          mixture={view.editor.current}
          onBack={() => setView({ kind: 'list' })}
        />
      </div>
    );
  if (view.kind === 'editor' && isAdmin)
    return (
      <SeedMixtureForm
        catalogue={catalogue}
        current={view.editor.current}
        onCancel={() => setView({ kind: 'list' })}
        onSaved={(mixture) => setView({ kind: 'editor', editor: { current: mixture } })}
      />
    );
  const name = (mixture: SeedMixture) => display.name('seed_mixtures', mixture);
  const shown = searchEntries(mixtures, {
    search,
    locale,
    name,
    texts: (mixture) => [
      mixture.name,
      name(mixture),
      display.field('seed_mixtures', { id: mixture.id }, 'notes', mixture.notes),
    ],
  });
  return (
    <div className="space-y-4">
      {isAdmin && removing && (
        <CatalogueRemovalDialog
          name={name(removing)}
          onCancel={() => setRemoving(undefined)}
          kind="seed_mixture"
          entry={removing}
          onRemoved={(said) => {
            setRemoving(undefined);
            setMessage(said);
          }}
        />
      )}
      <SuccessText role="status">{message && t(message)}</SuccessText>
      <CatalogueDescription isAdmin={isAdmin} />
      <Hint size="sm" className="leading-relaxed">
        {t('catalogue.mixtureGuidance')}
      </Hint>
      <TextField
        id="mixture-search"
        label={t('catalogue.searchMixtures')}
        type="search"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
      {isAdmin && (
        <Button disabled={!catalogue.crops.length} onClick={() => setView({ kind: 'editor', editor: {} })}>
          {t('catalogue.addMixture')}
        </Button>
      )}
      <ul className="space-y-3">
        {shown.map((mixture) => (
          <CatalogueEntryRow
            key={mixture.id}
            title={name(mixture)}
            actions={
              <>
                <Button
                  variant="secondary"
                  aria-label={t(isAdmin ? 'catalogue.editNamed' : 'catalogue.viewNamed', { name: name(mixture) })}
                  onClick={() => setView({ kind: 'editor', editor: { current: mixture } })}
                >
                  {t(isAdmin ? 'catalogue.edit' : 'catalogue.view')}
                </Button>
                {isAdmin && (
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
      {!shown.length && <p className="text-sm">{t('catalogue.noMixtures')}</p>}
      <CatalogueRefresh refresh={refresh} />
    </div>
  );
}
