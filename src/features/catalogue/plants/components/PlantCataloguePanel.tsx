import { useEffect, useState } from 'react';

import type { Catalogue, CompanionRule, PlantDetails, PlantFamily, PlantType } from '@/domain/catalogue/catalogue';
import { catalogueErrorMessage } from '@/features/catalogue/api/catalogueErrors';
import { removeCatalogueEntry } from '@/features/catalogue/api/catalogueRemovalRepository';
import { loadCatalogue, saveFamily, savePlant, saveRule } from '@/features/catalogue/api/catalogueRepository';
import { CatalogueDescription } from '@/features/catalogue/components/CatalogueDescription';
import { CatalogueEntries } from '@/features/catalogue/components/CatalogueEntries';
import type { CatalogueSection, CatalogueSelection } from '@/features/catalogue/components/CatalogueEntries';
import { CatalogueRemovalDialog } from '@/features/catalogue/components/CatalogueRemovalDialog';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import type { PlantDetailTarget } from '@/features/catalogue/plants/types/plantDetail';
import { useDetailScroll } from '@/shared/hooks/useDetailScroll';
import { usePhoneLayout } from '@/shared/hooks/usePhoneLayout';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';
import { Hint } from '@/shared/ui/Hint';
import { SuccessText } from '@/shared/ui/SuccessText';
import { TextField } from '@/shared/ui/TextField';

import { CompanionRuleForm } from './CompanionRuleForm';
import { PlantDetailNavigator } from './PlantDetailNavigator';
import { PlantEntryForm } from './PlantEntryForm';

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
  const display = useCatalogueText();
  const phone = usePhoneLayout();
  const [removing, setRemoving] = useState<CatalogueSelection>();
  const [data, setData] = useState<Catalogue | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<{ current?: CatalogueSelection } | null>(null);
  const [detail, setDetail] = useState<{ target: PlantDetailTarget; siblings: readonly PlantDetailTarget[] }>();
  const [guidanceEditing, setGuidanceEditing] = useState(false);
  const [message, setMessage] = useState('');
  const detailScroll = useDetailScroll(!detail && !editing && !loading);
  useEffect(() => {
    onEditingChange?.(!!editing || !!removing || guidanceEditing);
    return () => onEditingChange?.(false);
  }, [editing, removing, guidanceEditing, onEditingChange]);
  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError('');
    setEditing(null);
    setRemoving(undefined);
    void loadCatalogue(userId)
      .then((next) => {
        if (alive) setData(next);
      })
      .catch((problem) => {
        if (alive) setError(catalogueErrorMessage(problem, t));
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [userId, attempt]);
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
        <Button onClick={() => setAttempt((value) => value + 1)}>{t('translation.retry')}</Button>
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
          setLoading(true);
          detailScroll.restore();
          setDetail(undefined);
          setEditing(null);
          setAttempt((value) => value + 1);
        }}
      />
    );

  function saved(key: 'families' | 'plants' | 'rules', entry: CatalogueSelection) {
    setData((current) => {
      if (!current) return current;
      const entries = current[key] as readonly CatalogueSelection[];
      const next = entries.some((item) => item.id === entry.id)
        ? entries.map((item) => (item.id === entry.id ? entry : item))
        : [...entries, entry];
      if (key !== 'rules') next.sort((a, b) => ('name' in a ? a.name : '').localeCompare('name' in b ? b.name : ''));
      return { ...current, [key]: next };
    });
    setEditing({ current: entry });
    setMessage(t('translation.catalogueSaved'));
  }
  if (editing) {
    if (section === 'companions')
      return (
        <CompanionRuleForm
          readOnly={!data.isAdmin}
          families={data.families}
          plants={data.plants}
          cultivars={data.cultivars}
          current={editing.current as CompanionRule | undefined}
          onCancel={() => setEditing(null)}
          onSave={async (details) =>
            saved('rules', await saveRule(details, editing.current as CompanionRule | undefined))
          }
        />
      );
    return (
      <PlantEntryForm
        readOnly={!data.isAdmin}
        kind={section === 'families' ? 'family' : 'plant'}
        families={data.families}
        current={editing.current as PlantFamily | PlantType | undefined}
        onCancel={() => setEditing(null)}
        onSave={async (details) =>
          section === 'families'
            ? saved('families', await saveFamily(details, editing.current as PlantFamily | undefined))
            : saved('plants', await savePlant(details as PlantDetails, editing.current as PlantType | undefined))
        }
      />
    );
  }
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
        <CatalogueRemovalDialog
          name={display.name(
            section === 'families' ? 'plant_families' : 'plant_types',
            removing as PlantFamily | PlantType,
          )}
          removesCropGuidance={section === 'plants'}
          onCancel={() => setRemoving(undefined)}
          onRemove={() => removeCatalogueEntry(section === 'families' ? 'plant_family' : 'plant_type', removing)}
          onRemoved={() => {
            const key = section === 'families' ? 'families' : 'plants';
            setData(
              (current) => current && { ...current, [key]: current[key].filter((item) => item.id !== removing.id) },
            );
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
          {t(
            section === 'families'
              ? 'translation.addFamily'
              : section === 'plants'
                ? 'translation.addCrop'
                : 'translation.addRule',
          )}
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
      <Button variant="secondary" onClick={() => setAttempt((value) => value + 1)}>
        {t('catalogue.refresh')}
      </Button>
    </div>
  );
}
