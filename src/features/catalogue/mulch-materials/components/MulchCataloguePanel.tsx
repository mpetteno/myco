import { useEffect, useState } from 'react';

import type { MulchType } from '@/domain/catalogue/mulchCatalogue';
import { CatalogueDescription } from '@/features/catalogue/components/CatalogueDescription';
import { CatalogueRemovalDialog } from '@/features/catalogue/components/CatalogueRemovalDialog';
import { useDetailFocus } from '@/features/catalogue/hooks/useDetailFocus';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import { removeMulchType } from '@/features/catalogue/mulch-materials/api/mulchCatalogueRepository';
import { useMulchCatalogue } from '@/features/catalogue/mulch-materials/hooks/useMulchCatalogue';
import type { MulchEditing, MulchGroup } from '@/features/catalogue/mulch-materials/types/mulchEditing';
import {
  matchingMaterials,
  mulchGroups,
  plantTarget,
  plantTargets,
  withSavedMaterial,
} from '@/features/catalogue/mulch-materials/utils/mulchList';
import { PlantDetailNavigator } from '@/features/catalogue/plants/components/PlantDetailNavigator';
import type { PlantDetailTarget } from '@/features/catalogue/plants/types/plantDetail';
import { useDetailScroll } from '@/shared/hooks/useDetailScroll';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';
import { Hint } from '@/shared/ui/Hint';
import { SuccessText } from '@/shared/ui/SuccessText';
import { TextField } from '@/shared/ui/TextField';

import { MulchGroupSection } from './MulchGroupSection';
import { MulchTypeDetail } from './MulchTypeDetail';

export function MulchCataloguePanel({
  userId,
  onEditingChange,
}: {
  userId: string;
  onEditingChange?: (editing: boolean) => void;
}) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<MulchEditing | null>(null);
  const [plantDetail, setPlantDetail] = useState<{
    target: PlantDetailTarget;
    siblings: readonly PlantDetailTarget[];
  }>();
  const [plantEditing, setPlantEditing] = useState(false);
  const [removing, setRemoving] = useState<MulchType | null>(null);
  const [message, setMessage] = useState('');
  const { data, setData, loading, error, reload } = useMulchCatalogue(userId, () => {
    setEditing(null);
    setPlantDetail(undefined);
    setRemoving(null);
    setMessage('');
  });
  const detailScroll = useDetailScroll(!editing && !plantDetail && !loading);
  const detailContainer = useDetailFocus(editing?.formKey);
  useEffect(() => {
    onEditingChange?.(!!editing || !!removing || plantEditing);
    return () => onEditingChange?.(false);
  }, [editing, removing, plantEditing, onEditingChange]);
  function backToList() {
    detailScroll.restore();
    setEditing(null);
  }
  function saved(entry: MulchType) {
    setData((current) => withSavedMaterial(current, entry));
    setEditing((current) => ({ ...current, formKey: current?.formKey ?? entry.id, current: entry }));
    setMessage(t('translation.materialSaved'));
  }
  function edit(item: MulchType, group: MulchGroup) {
    detailScroll.remember();
    setEditing({ current: item, sequence: group.items.map((entry) => entry.id), formKey: item.id });
    setMessage('');
  }
  function openPlant(item: MulchType, group: MulchGroup) {
    const target = plantTarget(item);
    if (!target) return;
    detailScroll.remember();
    setPlantDetail({ target, siblings: plantTargets(group.items) });
  }
  if (loading)
    return (
      <p role="status" className="text-sm">
        {t('translation.loadingMulch')}
      </p>
    );
  if (error || !data)
    return (
      <div className="space-y-3">
        <ErrorText role="alert">{error}</ErrorText>
        <Button onClick={reload}>{t('translation.retry')}</Button>
      </div>
    );
  if (plantDetail)
    return (
      <PlantDetailNavigator
        userId={userId}
        initial={plantDetail.target}
        siblings={plantDetail.siblings}
        catalogue={data.plants}
        onEditingChange={setPlantEditing}
        onBack={() => {
          detailScroll.restore();
          setPlantDetail(undefined);
          reload();
        }}
      />
    );
  if (editing)
    return (
      <div ref={detailContainer}>
        <MulchTypeDetail data={data} editing={editing} onOpen={setEditing} onCancel={backToList} onSaved={saved} />
      </div>
    );
  const query = search.trim().toLocaleLowerCase(locale);
  const matches = matchingMaterials({ data, query, display, locale });
  const groups = mulchGroups(data, matches, { display, unclassifiedName: t('catalogue.unclassified') });
  return (
    <div className="space-y-4">
      {data.isAdmin && removing && (
        <CatalogueRemovalDialog
          key={removing.id}
          name={display.material(removing, { captured: false })}
          onCancel={() => setRemoving(null)}
          onRemove={() => removeMulchType(removing)}
          onRemoved={() => {
            setData((current) =>
              current ? { ...current, types: current.types.filter((item) => item.id !== removing.id) } : current,
            );
            setRemoving(null);
            setMessage(t('catalogue.removed'));
          }}
        />
      )}
      <CatalogueDescription isAdmin={data.isAdmin} />
      <TextField
        id="mulch-catalogue-search"
        label={t('catalogue.searchMulch')}
        type="search"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
      {data.isAdmin && (
        <Button
          onClick={() => {
            setEditing({ formKey: 'new' });
            setMessage('');
          }}
        >
          {t('translation.addMaterial')}
        </Button>
      )}
      <SuccessText role="status">{message}</SuccessText>
      {groups
        .filter((group) => group.items.length > 0 || group.living)
        .map((group) => (
          <MulchGroupSection
            key={group.id}
            group={group}
            categories={data.categories ?? []}
            isAdmin={data.isAdmin}
            searching={!!query}
            onEdit={edit}
            onRemove={(item) => {
              setRemoving(item);
              setMessage('');
            }}
            onOpenPlant={openPlant}
          />
        ))}
      {!matches.length && <Hint size="sm">{query ? t('translation.noMulch') : t('translation.noMulchYet')}</Hint>}
      <Button variant="secondary" onClick={reload}>
        {t('catalogue.refresh')}
      </Button>
    </div>
  );
}
