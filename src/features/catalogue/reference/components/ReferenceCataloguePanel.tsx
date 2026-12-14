import { useEffect, useState } from 'react';

import { referenceSections, referenceTables } from '@/domain/catalogue/referenceModel';
import type { Field, ReferenceData, ReferenceRow, ReferenceTable } from '@/domain/catalogue/referenceModel';
import { catalogueErrorMessage } from '@/features/catalogue/api/catalogueErrors';
import { removeCatalogueEntry } from '@/features/catalogue/api/catalogueRemovalRepository';
import { CatalogueDescription } from '@/features/catalogue/components/CatalogueDescription';
import { CatalogueEntryRow } from '@/features/catalogue/components/CatalogueEntryRow';
import { CatalogueRemovalDialog } from '@/features/catalogue/components/CatalogueRemovalDialog';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import { PlantDetailNavigator } from '@/features/catalogue/plants/components/PlantDetailNavigator';
import type { PlantDetailTarget } from '@/features/catalogue/plants/types/plantDetail';
import { loadReferenceData, removeCultivar } from '@/features/catalogue/reference/api/referenceRepository';
import { referenceText } from '@/features/catalogue/reference/utils/referenceText';
import { useDetailScroll } from '@/shared/hooks/useDetailScroll';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { SelectField } from '@/shared/ui/SelectField';
import { SuccessText } from '@/shared/ui/SuccessText';
import { TextField } from '@/shared/ui/TextField';

import { ReferenceForm } from './ReferenceForm';

export function ReferenceCataloguePanel({
  userId,
  section: controlledSection,
  initialSection = 'plant_cultivars',
  onEditingChange,
}: {
  userId: string;
  section?: ReferenceTable;
  initialSection?: ReferenceTable;
  onEditingChange?: (editing: boolean) => void;
}) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const text = (value: string) => referenceText(t, value);
  const [data, setData] = useState<ReferenceData>();
  const [selectedSection, setSection] = useState<ReferenceTable>(initialSection);
  const section = controlledSection ?? selectedSection;
  const [editing, setEditing] = useState<{ current?: ReferenceRow }>();
  const [guidance, setGuidance] = useState<{ target: PlantDetailTarget; siblings: readonly PlantDetailTarget[] }>();
  const [guidanceEditing, setGuidanceEditing] = useState(false);
  const [removing, setRemoving] = useState<ReferenceRow>();
  const [message, setMessage] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const detailScroll = useDetailScroll(!guidance && !!data);
  useEffect(() => {
    onEditingChange?.(!!editing || !!removing || guidanceEditing);
    return () => onEditingChange?.(false);
  }, [editing, removing, guidanceEditing, onEditingChange]);
  useEffect(() => {
    let alive = true;
    setError('');
    setData(undefined);
    setRemoving(undefined);
    void loadReferenceData(userId)
      .then((next) => {
        if (alive) setData(next);
      })
      .catch((e) => {
        if (alive) setError(catalogueErrorMessage(e, t));
      });
    return () => {
      alive = false;
    };
  }, [userId, attempt]);
  if (!data)
    return (
      <div className="space-y-3">
        <p role={error ? 'alert' : 'status'}>{error || t('catalogue.loadingReference')}</p>
        {error && <Button onClick={() => setAttempt(attempt + 1)}>{t('catalogue.refresh')}</Button>}
      </div>
    );
  if (guidance)
    return (
      <PlantDetailNavigator
        userId={userId}
        initial={guidance.target}
        siblings={guidance.siblings}
        onEditingChange={setGuidanceEditing}
        onBack={() => {
          setData(undefined);
          detailScroll.restore();
          setGuidance(undefined);
          setEditing(undefined);
          setAttempt(attempt + 1);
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
  function fieldValue(field: Field, row: ReferenceRow): string {
    const value = row[field.key];
    if (field.reference) {
      const item = data![field.reference].find((item) => item.id === value);
      return item
        ? display.field(field.reference, { id: item.id }, 'name', String(item.name))
        : t('catalogue.label.unknown');
    }
    if (field.key.endsWith('_target')) {
      const prefix = field.key.startsWith('current') ? 'current' : 'previous';
      const entity = row[`${prefix}_cultivar_id`]
        ? 'plant_cultivars'
        : row[`${prefix}_family_id`]
          ? 'plant_families'
          : 'plant_types';
      const target = row[`${prefix}_cultivar_id`] ?? row[`${prefix}_family_id`] ?? row[`${prefix}_plant_type_id`];
      const item = data![entity].find((item) => item.id === target);
      return item
        ? display.field(entity, { id: item.id, version: item.version }, 'name', String(item.name))
        : t('catalogue.label.unknown');
    }
    if (value === null || value === undefined) return t('catalogue.label.inherit_or_unknown');
    if (typeof value === 'boolean') return t(value ? 'catalogue.label.yes' : 'catalogue.label.no');
    return field.choices
      ? text(String(value))
      : ['name', 'notes', 'watering_notes'].includes(field.key) && section !== 'calendar_coverage'
        ? display.field(section, { id: row.id, version: row.version }, field.key, String(value))
        : String(value);
  }
  const title = (row: ReferenceRow) =>
    row.name
      ? display.field(
          section === 'calendar_coverage' ? 'calendar_profiles' : section,
          { id: row.id, version: row.version },
          'name',
          String(row.name),
        )
      : referenceSections[section].fields
          .filter((field) => field.key !== 'notes')
          .slice(0, 2)
          .map((field) => fieldValue(field, row))
          .join(' · ');
  const rows = data[section].filter((row) =>
    referenceSections[section].fields
      .map((field) => fieldValue(field, row))
      .join(' ')
      .toLocaleLowerCase(locale)
      .includes(search.trim().toLocaleLowerCase(locale)),
  );
  if (referenceSections[section].fields.some((field) => field.key === 'name')) {
    rows.sort((a, b) => title(a).localeCompare(title(b), locale));
  }
  return (
    <div className="space-y-4">
      {data.isAdmin && removing && (
        <CatalogueRemovalDialog
          key={removing.id}
          name={title(removing)}
          removesGuidance={section === 'plant_cultivars'}
          onCancel={() => setRemoving(undefined)}
          onRemove={() =>
            section === 'mulch_categories' ? removeCatalogueEntry('mulch_category', removing) : removeCultivar(removing)
          }
          onRemoved={() => {
            setRemoving(undefined);
            setMessage(t('catalogue.removed'));
            if (section === 'mulch_categories')
              setData(
                (current) =>
                  current && {
                    ...current,
                    mulch_categories: current.mulch_categories.filter((item) => item.id !== removing.id),
                  },
              );
            else setAttempt(attempt + 1);
          }}
        />
      )}
      <CatalogueDescription isAdmin={data.isAdmin} />
      {!controlledSection && (
        <SelectField
          id="reference-section"
          label={t('catalogue.section')}
          value={section}
          onChange={(e) => {
            setSection(e.target.value as ReferenceTable);
            setSearch('');
            setMessage('');
          }}
        >
          {referenceTables.map((table) => (
            <option key={table} value={table}>
              {t(referenceSections[table].label)}
            </option>
          ))}
        </SelectField>
      )}
      {['plant_cultivars', 'plant_guidance', 'plant_depths', 'plant_calendar_entries'].includes(section) && (
        <p className="text-sm">{t('catalogue.inheritance')}</p>
      )}
      <TextField
        id="reference-search"
        label={t('catalogue.search')}
        type="search"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      {data.isAdmin && <Button onClick={() => setEditing({})}>{t('catalogue.addEntry')}</Button>}
      <SuccessText role="status">{message}</SuccessText>
      <ul className="space-y-3">
        {rows.map((row) => (
          <CatalogueEntryRow
            key={row.id}
            title={title(row)}
            actions={
              <>
                {section === 'plant_cultivars' ? (
                  <Button
                    variant="secondary"
                    data-detail-entry={row.id}
                    onClick={() => {
                      const target = (item: ReferenceRow): PlantDetailTarget => ({
                        kind: 'cultivar',
                        id: item.id,
                        cropId: String(item.plant_type_id),
                        name: String(item.name),
                      });
                      detailScroll.remember();
                      setGuidance({ target: target(row), siblings: rows.map(target) });
                    }}
                  >
                    {t(data.isAdmin ? 'catalogue.edit' : 'translation.view')}
                  </Button>
                ) : (
                  data.isAdmin && (
                    <Button variant="secondary" onClick={() => setEditing({ current: row })}>
                      {t('catalogue.edit')}
                    </Button>
                  )
                )}
                {data.isAdmin && ['plant_cultivars', 'mulch_categories'].includes(section) && (
                  <Button
                    type="button"
                    variant="danger"
                    aria-label={t('catalogue.removeNamed', { name: title(row) })}
                    onClick={() => {
                      setRemoving(row);
                      setMessage('');
                    }}
                  >
                    {t('catalogue.remove')}
                  </Button>
                )}
              </>
            }
          />
        ))}
      </ul>
      {!rows.length && <p>{t('catalogue.noEntries')}</p>}
      <Button variant="secondary" onClick={() => setAttempt(attempt + 1)}>
        {t('catalogue.refresh')}
      </Button>
    </div>
  );
}
