import { useEffect, useState } from 'react';

import type { ReferenceRow, ReferenceTable } from '@/domain/catalogue/referenceModel';
import { CatalogueDescription } from '@/features/catalogue/components/CatalogueDescription';
import { CatalogueEntryRow } from '@/features/catalogue/components/CatalogueEntryRow';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import { PlantDetailNavigator } from '@/features/catalogue/plants/components/PlantDetailNavigator';
import type { PlantDetailTarget } from '@/features/catalogue/plants/types/plantDetail';
import { useReferenceData } from '@/features/catalogue/reference/hooks/useReferenceData';
import { useReferenceListState } from '@/features/catalogue/reference/hooks/useReferenceListState';
import { referenceRowTitle, visibleReferenceRows } from '@/features/catalogue/reference/utils/referenceRows';
import type { ReferenceListView } from '@/features/catalogue/reference/utils/referenceRows';
import { showsInheritance } from '@/features/catalogue/reference/utils/referenceSections';
import { useDetailScroll } from '@/shared/hooks/useDetailScroll';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { SuccessText } from '@/shared/ui/SuccessText';
import { TextField } from '@/shared/ui/TextField';

import { ReferenceEntryActions } from './ReferenceEntryActions';
import { ReferenceForm } from './ReferenceForm';
import { ReferenceLoadState } from './ReferenceLoadState';
import { ReferenceRemovalDialog } from './ReferenceRemovalDialog';
import { ReferenceSectionSelect } from './ReferenceSectionSelect';

type Props = {
  userId: string;
  /** A section the parent fixes; the section picker is then hidden. */
  section?: ReferenceTable;
  initialSection?: ReferenceTable;
  onEditingChange?: (editing: boolean) => void;
};

export function ReferenceCataloguePanel({
  userId,
  section: controlledSection,
  initialSection = 'plant_cultivars',
  onEditingChange,
}: Props) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const [editing, setEditing] = useState<{ current?: ReferenceRow }>();
  const [guidance, setGuidance] = useState<{ target: PlantDetailTarget; siblings: readonly PlantDetailTarget[] }>();
  const [guidanceEditing, setGuidanceEditing] = useState(false);
  const [removing, setRemoving] = useState<ReferenceRow>();
  const list = useReferenceListState(controlledSection, initialSection);
  const { section } = list;
  const { data, setData, error, reload } = useReferenceData(userId, () => setRemoving(undefined));
  const detailScroll = useDetailScroll(!guidance && !!data);
  useEffect(() => {
    onEditingChange?.(!!editing || !!removing || guidanceEditing);
    return () => onEditingChange?.(false);
  }, [editing, removing, guidanceEditing, onEditingChange]);
  if (!data) return <ReferenceLoadState error={error} retryLabel={t('catalogue.refresh')} onRetry={reload} />;
  if (guidance)
    return (
      <PlantDetailNavigator
        userId={userId}
        initial={guidance.target}
        siblings={guidance.siblings}
        onEditingChange={setGuidanceEditing}
        onBack={() => {
          detailScroll.restore();
          setGuidance(undefined);
          setEditing(undefined);
          reload();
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
        onSaved={(row) => {
          setEditing({ current: row });
          setData(
            (current) =>
              current && { ...current, [section]: [...current[section].filter((item) => item.id !== row.id), row] },
          );
        }}
      />
    );
  const view: ReferenceListView = { data, section, t, display, locale };
  const title = (row: ReferenceRow) => referenceRowTitle(view, row);
  const rows = visibleReferenceRows(view, list.search);
  function openCultivar(row: ReferenceRow) {
    const target = (item: ReferenceRow): PlantDetailTarget => ({
      kind: 'cultivar',
      id: item.id,
      cropId: String(item.plant_type_id),
      name: String(item.name),
    });
    detailScroll.remember();
    setGuidance({ target: target(row), siblings: rows.map(target) });
  }
  function removed(row: ReferenceRow) {
    setRemoving(undefined);
    list.setMessage(t('catalogue.removed'));
    if (section === 'mulch_categories')
      setData(
        (current) =>
          current && { ...current, mulch_categories: current.mulch_categories.filter((item) => item.id !== row.id) },
      );
    else reload();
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
          onRemoved={() => removed(removing)}
        />
      )}
      <CatalogueDescription isAdmin={data.isAdmin} />
      {!controlledSection && <ReferenceSectionSelect section={section} onChange={list.chooseSection} />}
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
      <Button variant="secondary" onClick={reload}>
        {t('catalogue.refresh')}
      </Button>
    </div>
  );
}
