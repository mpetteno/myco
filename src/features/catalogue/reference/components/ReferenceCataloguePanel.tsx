import { useState } from 'react';

import type { ReferenceRow } from '@/domain/catalogue/referenceModel';
import { CatalogueDescription } from '@/features/catalogue/components/CatalogueDescription';
import { CatalogueEntryRow } from '@/features/catalogue/components/CatalogueEntryRow';
import { CatalogueRefresh } from '@/features/catalogue/components/CatalogueRefresh';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { PlantDetailNavigator } from '@/features/catalogue/plants/components/PlantDetailNavigator';
import type { PlantDetailTarget } from '@/features/catalogue/plants/types/plantDetail';
import { useReferenceCatalogue } from '@/features/catalogue/reference/hooks/useReferenceCatalogue';
import { useReferenceListState } from '@/features/catalogue/reference/hooks/useReferenceListState';
import { referenceRowTitle, visibleReferenceRows } from '@/features/catalogue/reference/utils/referenceRows';
import type { ReferenceListView } from '@/features/catalogue/reference/utils/referenceRows';
import { showsInheritance } from '@/features/catalogue/reference/utils/referenceSections';
import type { SharedReferenceTable } from '@/features/catalogue/reference/utils/referenceSections';
import { useDetailScroll } from '@/shared/hooks/useDetailScroll';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { SuccessText } from '@/shared/ui/SuccessText';
import { TextField } from '@/shared/ui/TextField';

import { ReferenceEntryActions } from './ReferenceEntryActions';
import { ReferenceForm } from './ReferenceForm';
import { ReferenceLoadState } from './ReferenceLoadState';
import { ReferenceRemovalDialog } from './ReferenceRemovalDialog';

export function ReferenceCataloguePanel({ section }: { section: SharedReferenceTable }) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const [editing, setEditing] = useState<{ current?: ReferenceRow }>();
  const [guidance, setGuidance] = useState<{ target: PlantDetailTarget; siblings: readonly PlantDetailTarget[] }>();
  const [removing, setRemoving] = useState<ReferenceRow>();
  const list = useReferenceListState();
  const { data, error, reload, refresh } = useReferenceCatalogue(() => {
    setRemoving(undefined);
    list.setMessage('');
  });
  const detailScroll = useDetailScroll(!guidance && !!data);
  if (!data) return <ReferenceLoadState error={error} retryLabel={t('catalogue.refresh')} onRetry={reload} />;
  if (guidance)
    return (
      <PlantDetailNavigator
        initial={guidance.target}
        siblings={guidance.siblings}
        onBack={() => {
          detailScroll.restore();
          setGuidance(undefined);
          setEditing(undefined);
        }}
      />
    );
  if (editing && data.isAdmin)
    return (
      <ReferenceForm
        table={section}
        data={data}
        current={editing.current}
        onCancel={() => setEditing(undefined)}
        onSaved={(row) => setEditing({ current: row })}
      />
    );
  const view: ReferenceListView = { data, section, t, display, locale };
  const title = (row: ReferenceRow) => referenceRowTitle(view, row);
  const rows = visibleReferenceRows(view, list.search);
  function openCultivar(row: ReferenceRow) {
    const target = (item: ReferenceRow): PlantDetailTarget => ({
      kind: 'cultivar',
      id: item.id,
      cropId: String(item.crop_id),
      name: String(item.name),
    });
    detailScroll.remember();
    setGuidance({ target: target(row), siblings: rows.map(target) });
  }
  function removed(said: TranslationKey) {
    setRemoving(undefined);
    list.setMessage(t(said));
  }
  return (
    <div className="space-y-4">
      {data.isAdmin && removing && (
        <ReferenceRemovalDialog
          key={removing.id}
          row={removing}
          section={section}
          name={title(removing)}
          onCancel={() => setRemoving(undefined)}
          onRemoved={removed}
        />
      )}
      <CatalogueDescription isAdmin={data.isAdmin} />
      {showsInheritance(section) && <p className="text-sm">{t('catalogue.inheritance')}</p>}
      <TextField
        id="reference-search"
        label={t('catalogue.search')}
        type="search"
        value={list.search}
        onChange={(e) => list.setSearch(e.target.value)}
      />
      {data.isAdmin && <Button onClick={() => setEditing({})}>{t('catalogue.addEntry')}</Button>}
      <SuccessText role="status">{list.message}</SuccessText>
      <ul className="space-y-3">
        {rows.map((row) => (
          <CatalogueEntryRow
            key={row.id}
            title={title(row)}
            actions={
              <ReferenceEntryActions
                row={row}
                section={section}
                isAdmin={data.isAdmin}
                title={title(row)}
                onOpen={openCultivar}
                onEdit={(current) => setEditing({ current })}
                onRemove={(current) => {
                  setRemoving(current);
                  list.setMessage('');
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
