import { useState } from 'react';

import type { ReferenceRow } from '@/domain/catalogue/referenceTables';
import { CatalogueDescription } from '@/features/catalogue/components/CatalogueDescription';
import { CatalogueEntryRow } from '@/features/catalogue/components/CatalogueEntryRow';
import { CatalogueListFilter } from '@/features/catalogue/components/CatalogueListFilter';
import { CatalogueLoadState } from '@/features/catalogue/components/CatalogueLoadState';
import { CatalogueRefresh } from '@/features/catalogue/components/CatalogueRefresh';
import { useListQuery, usePlantPages } from '@/features/catalogue/hooks/catalogueBrowsingContext';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { PlantDetailContent } from '@/features/catalogue/plants/components/PlantDetailContent';
import type { PlantDetailTarget } from '@/features/catalogue/plants/types/plantDetail';
import { useReferenceCatalogue } from '@/features/catalogue/reference/hooks/useReferenceCatalogue';
import { referenceRowTitle, visibleReferenceRows } from '@/features/catalogue/reference/utils/referenceRows';
import type { ReferenceListView } from '@/features/catalogue/reference/utils/referenceRows';
import { newReferenceHeading, showsInheritance } from '@/features/catalogue/reference/utils/referenceSections';
import type { SharedReferenceTable } from '@/features/catalogue/reference/utils/referenceSections';
import type { CatalogueListView } from '@/features/catalogue/types/catalogueView';
import { useDetailScroll } from '@/shared/hooks/useDetailScroll';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { inTextOrder } from '@/shared/i18n/textOrder';
import { Button } from '@/shared/ui/Button';
import { SuccessText } from '@/shared/ui/SuccessText';
import { TextField } from '@/shared/ui/TextField';

import { ReferenceEntryActions } from './ReferenceEntryActions';
import { ReferenceForm } from './ReferenceForm';
import { ReferenceRemovalDialog } from './ReferenceRemovalDialog';

/**
 * A section of the reference editor: its list, an entry's form, or the page of the catalogue's
 * trail when it shows a cultivar. The cultivars can be narrowed to those of one crop.
 */
export function ReferenceCataloguePanel({ section }: { section: SharedReferenceTable }) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  // Only the cultivars are a section of the catalogue page with plant pages and a filter.
  const cultivars = section === 'plant_cultivars' ? section : undefined;
  const pages = usePlantPages(cultivars);
  const [query, changeQuery] = useListQuery(cultivars);
  const [view, setView] = useState<CatalogueListView<{ current?: ReferenceRow }>>({ kind: 'list' });
  const [removing, setRemoving] = useState<ReferenceRow>();
  // What the last removal said, worded while the panel draws: a saved entry's editor says so itself.
  const [message, setMessage] = useState<TranslationKey | null>(null);
  const { data, isAdmin, error, reload, refresh } = useReferenceCatalogue(() => {
    setRemoving(undefined);
    setMessage(null);
  });
  const detailScroll = useDetailScroll(!pages.page && !!data);
  // The page reads what it shows by itself: a link may lead here before the list was read.
  if (pages.page) return <PlantDetailContent page={pages.page} />;
  if (!data) return <CatalogueLoadState loading="catalogue.loadingReference" error={error} onRetry={reload} />;
  const words: ReferenceListView = { references: data, section, t, display, locale };
  const title = (row: ReferenceRow) => referenceRowTitle(words, row);
  if (view.kind === 'editor' && isAdmin)
    return (
      <ReferenceForm
        table={section}
        references={data}
        title={view.editor.current ? title(view.editor.current) : t(newReferenceHeading(section))}
        current={view.editor.current}
        onCancel={() => setView({ kind: 'list' })}
        onSaved={(row) => setView({ kind: 'editor', editor: { current: row } })}
      />
    );
  const rows = visibleReferenceRows(words, query.search, query.parentId);
  function openCultivar(row: ReferenceRow) {
    const target = (item: ReferenceRow): PlantDetailTarget => ({
      kind: 'cultivar',
      id: item.id,
      cropId: String(item.crop_id),
      name: String(item.name),
    });
    detailScroll.remember();
    pages.open({ target: target(row), siblings: rows.map(target) }, detailScroll.restore);
  }
  const { crops, cultivars: allCultivars = [] } = data.plantCatalogue;
  const cropName = (id: unknown) => {
    const crop = crops.find((item) => item.id === id);
    return crop ? display.name('crops', crop) : '';
  };
  // The crops to narrow the cultivars by: those that have a cultivar.
  const cropChoices = inTextOrder(
    crops.filter((crop) => allCultivars.some((cultivar) => cultivar.cropId === crop.id)),
    (crop) => cropName(crop.id),
    locale,
  );
  function removed(said: TranslationKey) {
    setRemoving(undefined);
    setMessage(said);
  }
  return (
    <div className="space-y-4">
      {isAdmin && removing && (
        <ReferenceRemovalDialog
          key={removing.id}
          row={removing}
          section={section}
          name={[cultivars && cropName(removing.crop_id), title(removing)].filter(Boolean).join(' · ')}
          onCancel={() => setRemoving(undefined)}
          onRemoved={removed}
        />
      )}
      <CatalogueDescription isAdmin={isAdmin} />
      {showsInheritance(section) && <p className="text-sm">{t('catalogue.inheritance')}</p>}
      {cultivars ? (
        <CatalogueListFilter
          id="reference-search"
          searchLabel={t('catalogue.search')}
          filterLabel={t('catalogue.label.crop')}
          allLabel={t('catalogue.allCrops')}
          choices={cropChoices.map((crop) => ({ id: crop.id, name: cropName(crop.id) }))}
          query={query}
          onChange={changeQuery}
        />
      ) : (
        <TextField
          id="reference-search"
          label={t('catalogue.search')}
          type="search"
          value={query.search}
          onChange={(event) => changeQuery({ search: event.target.value })}
        />
      )}
      {isAdmin && (
        <Button onClick={() => setView({ kind: 'editor', editor: {} })}>{t(newReferenceHeading(section))}</Button>
      )}
      <SuccessText role="status">{message && t(message)}</SuccessText>
      <ul className="space-y-3">
        {rows.map((row) => (
          <CatalogueEntryRow
            key={row.id}
            title={title(row)}
            detail={cultivars && cropName(row.crop_id)}
            actions={
              <ReferenceEntryActions
                row={row}
                section={section}
                isAdmin={isAdmin}
                title={title(row)}
                onOpen={openCultivar}
                onEdit={(current) => setView({ kind: 'editor', editor: { current } })}
                onRemove={(current) => {
                  setRemoving(current);
                  setMessage(null);
                }}
              />
            }
          />
        ))}
      </ul>
      {!rows.length && <p>{t('catalogue.noEntries')}</p>}
      <CatalogueRefresh refresh={refresh} />
    </div>
  );
}
