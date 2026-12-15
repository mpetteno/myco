import { useEffect, useState } from 'react';

import type { PlantFamily, PlantType } from '@/domain/catalogue/catalogue';
import { CatalogueDescription } from '@/features/catalogue/components/CatalogueDescription';
import { CatalogueEntries } from '@/features/catalogue/components/CatalogueEntries';
import type { CatalogueSection, CatalogueSelection } from '@/features/catalogue/components/CatalogueEntries';
import { usePlantCatalogue } from '@/features/catalogue/plants/hooks/usePlantCatalogue';
import type { PlantDetailTarget } from '@/features/catalogue/plants/types/plantDetail';
import { withSavedEntry, withoutEntry } from '@/features/catalogue/plants/utils/plantCatalogueEntries';
import type { SavedList } from '@/features/catalogue/plants/utils/plantCatalogueEntries';
import { useDetailScroll } from '@/shared/hooks/useDetailScroll';
import { usePhoneLayout } from '@/shared/hooks/usePhoneLayout';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';
import { Hint } from '@/shared/ui/Hint';
import { SuccessText } from '@/shared/ui/SuccessText';
import { TextField } from '@/shared/ui/TextField';

import { PlantCatalogueEditor } from './PlantCatalogueEditor';
import { PlantDetailNavigator } from './PlantDetailNavigator';
import { PlantRemovalDialog } from './PlantRemovalDialog';

// The button that adds an entry to each section.
const addLabels = {
  families: 'translation.addFamily',
  plants: 'translation.addCrop',
  companions: 'translation.addRule',
} as const satisfies Record<CatalogueSection, TranslationKey>;

export function PlantCataloguePanel({
  userId,
  section,
  onEditingChange,
}: {
  userId: string;
  section: CatalogueSection;
  onEditingChange?: (editing: boolean) => void;
}) {
  const { t } = useI18n();
  const phone = usePhoneLayout();
  const [removing, setRemoving] = useState<CatalogueSelection>();
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<{ current?: CatalogueSelection } | null>(null);
  const [detail, setDetail] = useState<{ target: PlantDetailTarget; siblings: readonly PlantDetailTarget[] }>();
  const [guidanceEditing, setGuidanceEditing] = useState(false);
  const [message, setMessage] = useState('');
  const { data, setData, loading, error, reload } = usePlantCatalogue(userId, () => {
    setEditing(null);
    setRemoving(undefined);
  });
  const detailScroll = useDetailScroll(!detail && !editing && !loading);
  useEffect(() => {
    onEditingChange?.(!!editing || !!removing || guidanceEditing);
    return () => onEditingChange?.(false);
  }, [editing, removing, guidanceEditing, onEditingChange]);
  if (loading)
    return (
      <p role="status" className="text-sm">
        {t('translation.loadingPlants')}
      </p>
    );
  if (error || !data)
    return (
      <div className="space-y-3">
        <ErrorText role="alert">{error}</ErrorText>
        <Button onClick={reload}>{t('translation.retry')}</Button>
      </div>
    );

  if (detail)
    return (
      <PlantDetailNavigator
        userId={userId}
        initial={detail.target}
        siblings={detail.siblings}
        catalogue={data}
        onEditingChange={setGuidanceEditing}
        onBack={() => {
          detailScroll.restore();
          setDetail(undefined);
          reload();
        }}
      />
    );

  function saved(key: SavedList, entry: CatalogueSelection) {
    setData((current) => withSavedEntry(current, key, entry));
    setEditing({ current: entry });
    setMessage(t('translation.catalogueSaved'));
  }
  if (editing)
    return (
      <PlantCatalogueEditor
        section={section}
        data={data}
        current={editing.current}
        onCancel={() => setEditing(null)}
        onSaved={saved}
      />
    );
  const cannotAdd =
    section === 'plants'
      ? data.families.length === 0
      : section === 'companions' && data.families.length + data.plants.length === 0;
  const description = (
    <>
      <CatalogueDescription isAdmin={data.isAdmin} />
      <Hint size="sm" className="leading-relaxed">
        {t('catalogue.planningGuidance')}
      </Hint>
    </>
  );
  return (
    <div className="space-y-4">
      {data.isAdmin && removing && section !== 'companions' && (
        <PlantRemovalDialog
          section={section}
          entry={removing as PlantFamily | PlantType}
          onCancel={() => setRemoving(undefined)}
          onRemoved={() => {
            setData((current) => withoutEntry(current, section, removing.id));
            setRemoving(undefined);
            setMessage(t('catalogue.removed'));
          }}
        />
      )}
      {!phone && description}
      <TextField
        id="catalogue-search"
        label={t('translation.searchCatalogue')}
        type="search"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
      {phone && description}
      {data.isAdmin && (
        <Button
          disabled={cannotAdd}
          onClick={() => {
            setEditing({});
            setMessage('');
          }}
        >
          {t(addLabels[section])}
        </Button>
      )}
      {data.isAdmin && cannotAdd && <Hint size="sm">{t('translation.familyFirst')}</Hint>}
      <SuccessText role="status">{message}</SuccessText>
      <CatalogueEntries
        onRemove={section === 'companions' ? undefined : setRemoving}
        onOpen={
          section === 'companions'
            ? undefined
            : (entry, entries) => {
                const target = (item: CatalogueSelection): PlantDetailTarget => ({
                  kind: section === 'families' ? 'family' : 'crop',
                  id: item.id,
                  name: (item as PlantFamily | PlantType).name,
                });
                detailScroll.remember();
                setDetail({ target: target(entry), siblings: entries.map(target) });
              }
        }
        data={data}
        section={section}
        search={search}
        onEdit={(current) => {
          setEditing({ current });
          setMessage('');
        }}
      />
      <Button variant="secondary" onClick={reload}>
        {t('catalogue.refresh')}
      </Button>
    </div>
  );
}
