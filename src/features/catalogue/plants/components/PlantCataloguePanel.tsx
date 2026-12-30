import { useState } from 'react';

import { CatalogueDescription } from '@/features/catalogue/components/CatalogueDescription';
import { CatalogueEntries } from '@/features/catalogue/components/CatalogueEntries';
import type { PlantListEntry, PlantListKind } from '@/features/catalogue/components/CatalogueEntries';
import { CatalogueListFilter } from '@/features/catalogue/components/CatalogueListFilter';
import { CatalogueLoadState } from '@/features/catalogue/components/CatalogueLoadState';
import { CatalogueRefresh } from '@/features/catalogue/components/CatalogueRefresh';
import { useListQuery, usePlantPages } from '@/features/catalogue/hooks/catalogueBrowsingContext';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { usePlantCatalogue } from '@/features/catalogue/plants/hooks/usePlantCatalogue';
import type { PlantDetailTarget } from '@/features/catalogue/plants/types/plantDetail';
import type { CatalogueListView } from '@/features/catalogue/types/catalogueView';
import { savedKey } from '@/features/catalogue/utils/saveWords';
import { useDetailScroll } from '@/shared/hooks/useDetailScroll';
import { usePhoneLayout } from '@/shared/hooks/usePhoneLayout';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { inTextOrder } from '@/shared/i18n/textOrder';
import { Button } from '@/shared/ui/Button';
import { Hint } from '@/shared/ui/Hint';
import { SuccessText } from '@/shared/ui/SuccessText';
import { TextField } from '@/shared/ui/TextField';

import { PlantDetailContent } from './PlantDetailContent';
import { PlantEntryForm } from './PlantEntryForm';
import { PlantRemovalDialog } from './PlantRemovalDialog';

// The button that adds an entry to each section.
const addLabels = {
  families: 'catalogue.addFamily',
  plants: 'catalogue.addCrop',
} as const satisfies Record<PlantListKind, TranslationKey>;

/**
 * The families or the crops: the list, a new entry's form, or the page of the catalogue's trail
 * when it shows one of these entries. The crops can be narrowed to those of one family.
 */
export function PlantCataloguePanel({ section }: { section: PlantListKind }) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const phoneLayout = usePhoneLayout();
  const pages = usePlantPages(section);
  const [query, changeQuery] = useListQuery(section);
  const [view, setView] = useState<CatalogueListView<{ current?: PlantListEntry }>>({ kind: 'list' });
  const [removing, setRemoving] = useState<PlantListEntry>();
  // What the last save or removal said, worded while the panel draws.
  const [message, setMessage] = useState<TranslationKey | null>(null);
  const { data, isAdmin, error, reload, refresh } = usePlantCatalogue(() => {
    setView({ kind: 'list' });
    setRemoving(undefined);
    setMessage(null);
  });
  const detailScroll = useDetailScroll(!pages.page && view.kind === 'list' && !!data);
  // The page reads what it shows by itself: a link may lead here before the list was read.
  if (pages.page) return <PlantDetailContent page={pages.page} />;
  if (!data) return <CatalogueLoadState loading="catalogue.loadingPlants" error={error} onRetry={reload} />;
  if (view.kind === 'editor' && isAdmin)
    return (
      <PlantEntryForm
        kind={section === 'families' ? 'family' : 'crop'}
        families={data.families}
        catalogue={data}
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
    pages.open({ target: target(entry), siblings: shown.map(target) }, detailScroll.restore);
  }
  const familyName = (id: string) => {
    const family = data.families.find((item) => item.id === id);
    return family ? display.name('plant_families', family) : '';
  };
  // The families to narrow the crops by: those that have a crop.
  const families = inTextOrder(
    data.families.filter((family) => data.crops.some((crop) => crop.familyId === family.id)),
    (family) => familyName(family.id),
    locale,
  );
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
      {section === 'plants' ? (
        <CatalogueListFilter
          id="catalogue-search"
          searchLabel={t('catalogue.searchCatalogue')}
          filterLabel={t('catalogue.label.family')}
          allLabel={t('catalogue.allFamilies')}
          choices={families.map((family) => ({ id: family.id, name: familyName(family.id) }))}
          query={query}
          onChange={changeQuery}
        />
      ) : (
        <TextField
          id="catalogue-search"
          label={t('catalogue.searchCatalogue')}
          type="search"
          value={query.search}
          onChange={(event) => changeQuery({ search: event.target.value })}
        />
      )}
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
      {isAdmin && cannotAdd && <Hint size="sm">{t('catalogue.familyFirst')}</Hint>}
      <SuccessText role="status">{message && t(message)}</SuccessText>
      <CatalogueEntries
        catalogue={data}
        kind={section}
        search={query.search}
        familyId={query.parentId}
        isAdmin={isAdmin}
        onOpen={open}
        onRemove={setRemoving}
      />
      <CatalogueRefresh refresh={refresh} />
    </div>
  );
}
