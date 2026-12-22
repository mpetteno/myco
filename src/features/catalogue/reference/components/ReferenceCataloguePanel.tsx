import { useState } from 'react';

import type { ReferenceRow } from '@/domain/catalogue/referenceTables';
import { CatalogueDescription } from '@/features/catalogue/components/CatalogueDescription';
import { CatalogueEntryRow } from '@/features/catalogue/components/CatalogueEntryRow';
import { CatalogueLoadState } from '@/features/catalogue/components/CatalogueLoadState';
import { CatalogueRefresh } from '@/features/catalogue/components/CatalogueRefresh';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { PlantDetailContent } from '@/features/catalogue/plants/components/PlantDetailContent';
import type { PlantDetailTarget } from '@/features/catalogue/plants/types/plantDetail';
import { useReferenceCatalogue } from '@/features/catalogue/reference/hooks/useReferenceCatalogue';
import { referenceRowTitle, visibleReferenceRows } from '@/features/catalogue/reference/utils/referenceRows';
import type { ReferenceListView } from '@/features/catalogue/reference/utils/referenceRows';
import { showsInheritance } from '@/features/catalogue/reference/utils/referenceSections';
import type { SharedReferenceTable } from '@/features/catalogue/reference/utils/referenceSections';
import type { CatalogueListView } from '@/features/catalogue/types/catalogueView';
import { useDetailScroll } from '@/shared/hooks/useDetailScroll';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { SuccessText } from '@/shared/ui/SuccessText';
import { TextField } from '@/shared/ui/TextField';

import { ReferenceEntryActions } from './ReferenceEntryActions';
import { ReferenceForm } from './ReferenceForm';
import { ReferenceRemovalDialog } from './ReferenceRemovalDialog';

/** A section of the reference editor: its list, an entry's form, or a cultivar's page. */
export function ReferenceCataloguePanel({ section }: { section: SharedReferenceTable }) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const [view, setView] = useState<CatalogueListView<{ current?: ReferenceRow }>>({ kind: 'list' });
  const [removing, setRemoving] = useState<ReferenceRow>();
  const [search, setSearch] = useState('');
  // What the last removal said, worded while the panel draws: a saved entry's editor says so itself.
  const [message, setMessage] = useState<TranslationKey | null>(null);
  const { data, isAdmin, error, reload, refresh } = useReferenceCatalogue(() => {
    setRemoving(undefined);
    setMessage(null);
  });
  const detailScroll = useDetailScroll(view.kind !== 'plant' && !!data);
  if (!data) return <CatalogueLoadState loading="catalogue.loadingReference" error={error} onRetry={reload} />;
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
  if (view.kind === 'editor' && isAdmin)
    return (
      <ReferenceForm
        table={section}
        references={data}
        current={view.editor.current}
        onCancel={() => setView({ kind: 'list' })}
        onSaved={(row) => setView({ kind: 'editor', editor: { current: row } })}
      />
    );
  const words: ReferenceListView = { references: data, section, t, display, locale };
  const title = (row: ReferenceRow) => referenceRowTitle(words, row);
  const rows = visibleReferenceRows(words, search);
  function openCultivar(row: ReferenceRow) {
    const target = (item: ReferenceRow): PlantDetailTarget => ({
      kind: 'cultivar',
      id: item.id,
      cropId: String(item.crop_id),
      name: String(item.name),
    });
    detailScroll.remember();
    setView({ kind: 'plant', page: { target: target(row), siblings: rows.map(target) } });
  }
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
          name={title(removing)}
          onCancel={() => setRemoving(undefined)}
          onRemoved={removed}
        />
      )}
      <CatalogueDescription isAdmin={isAdmin} />
      {showsInheritance(section) && <p className="text-sm">{t('catalogue.inheritance')}</p>}
      <TextField
        id="reference-search"
        label={t('catalogue.search')}
        type="search"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
      {isAdmin && <Button onClick={() => setView({ kind: 'editor', editor: {} })}>{t('catalogue.addEntry')}</Button>}
      <SuccessText role="status">{message && t(message)}</SuccessText>
      <ul className="space-y-3">
        {rows.map((row) => (
          <CatalogueEntryRow
            key={row.id}
            title={title(row)}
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
