import { useState } from 'react';

import { CatalogueDescription } from '@/features/catalogue/components/CatalogueDescription';
import { CatalogueEntries } from '@/features/catalogue/components/CatalogueEntries';
import type { PlantListEntry, PlantListKind } from '@/features/catalogue/components/CatalogueEntries';
import { CatalogueLoadState } from '@/features/catalogue/components/CatalogueLoadState';
import { CatalogueRefresh } from '@/features/catalogue/components/CatalogueRefresh';
import { usePlantCatalogue } from '@/features/catalogue/plants/hooks/usePlantCatalogue';
import type { PlantDetailTarget } from '@/features/catalogue/plants/types/plantDetail';
import type { CatalogueListView } from '@/features/catalogue/types/catalogueView';
import { savedKey } from '@/features/catalogue/utils/saveWords';
import { useDetailScroll } from '@/shared/hooks/useDetailScroll';
import { usePhoneLayout } from '@/shared/hooks/usePhoneLayout';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { Hint } from '@/shared/ui/Hint';
import { SuccessText } from '@/shared/ui/SuccessText';
import { TextField } from '@/shared/ui/TextField';

import { PlantDetailContent } from './PlantDetailContent';
import { PlantEntryForm } from './PlantEntryForm';
import { PlantRemovalDialog } from './PlantRemovalDialog';

// The button that adds an entry to each section.
const addLabels = {
  families: 'translation.addFamily',
  plants: 'translation.addCrop',
} as const satisfies Record<PlantListKind, TranslationKey>;

/** The families or the crops: the list, a new entry's form, or an entry's page. */
export function PlantCataloguePanel({ section }: { section: PlantListKind }) {
  const { t } = useI18n();
  const phoneLayout = usePhoneLayout();
  const [view, setView] = useState<CatalogueListView<{ current?: PlantListEntry }>>({ kind: 'list' });
  const [removing, setRemoving] = useState<PlantListEntry>();
  const [search, setSearch] = useState('');
  // What the last save or removal said, worded while the panel draws.
  const [message, setMessage] = useState<TranslationKey | null>(null);
  const { data, isAdmin, error, reload, refresh } = usePlantCatalogue(() => {
    setView({ kind: 'list' });
    setRemoving(undefined);
    setMessage(null);
  });
  const detailScroll = useDetailScroll(view.kind === 'list' && !!data);
  if (!data) return <CatalogueLoadState loading="translation.loadingPlants" error={error} onRetry={reload} />;
  if (view.kind === 'plant')
    return (
      <PlantDetailContent
        initial={view.page.target}
        siblings={view.page.siblings}
        onBack={() => {
          detailScroll.restore();
          setView({ kind: 'list' });
        }}
      />
    );
  if (view.kind === 'editor')
    return (
      <PlantEntryForm
        readOnly={!isAdmin}
        kind={section === 'families' ? 'family' : 'crop'}
        families={data.families}
        current={view.editor.current}
        onCancel={() => setView({ kind: 'list' })}
        onSaved={(entry, readAgain) => {
          setView({ kind: 'editor', editor: { current: entry } });
          setMessage(savedKey(readAgain));
        }}
      />
    );
  const cannotAdd = section === 'plants' && data.families.length === 0;
  const description = (
    <>
      <CatalogueDescription isAdmin={isAdmin} />
      <Hint size="sm" className="leading-relaxed">
        {t('catalogue.planningGuidance')}
      </Hint>
    </>
  );
  // An entry's page, with the entries the list shows beside it.
  function open(entry: PlantListEntry, shown: readonly PlantListEntry[]) {
    const target = (item: PlantListEntry): PlantDetailTarget => ({
      kind: section === 'families' ? 'family' : 'crop',
      id: item.id,
      name: item.name,
    });
    detailScroll.remember();
    setView({ kind: 'plant', page: { target: target(entry), siblings: shown.map(target) } });
  }
  return (
    <div className="space-y-4">
      {isAdmin && removing && (
        <PlantRemovalDialog
          section={section}
          entry={removing}
          onCancel={() => setRemoving(undefined)}
          onRemoved={(said) => {
            setRemoving(undefined);
            setMessage(said);
          }}
        />
      )}
      {!phoneLayout && description}
      <TextField
        id="catalogue-search"
        label={t('translation.searchCatalogue')}
        type="search"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
      {phoneLayout && description}
      {isAdmin && (
        <Button
          disabled={cannotAdd}
          onClick={() => {
            setView({ kind: 'editor', editor: {} });
            setMessage(null);
          }}
        >
          {t(addLabels[section])}
        </Button>
      )}
      {isAdmin && cannotAdd && <Hint size="sm">{t('translation.familyFirst')}</Hint>}
      <SuccessText role="status">{message && t(message)}</SuccessText>
      <CatalogueEntries
        catalogue={data}
        kind={section}
        search={search}
        isAdmin={isAdmin}
        onOpen={open}
        onRemove={setRemoving}
      />
      <CatalogueRefresh refresh={refresh} />
    </div>
  );
}
