import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';

import { MAX_MONTH_WINDOWS } from '@/domain/catalogue/calendarMonths';
import { moonPreferenceLabels, moonPreferences, MAX_SCIENTIFIC_NAME_LENGTH } from '@/domain/catalogue/catalogue';
import type { Catalogue } from '@/domain/catalogue/catalogue';
import { isTranslatableCatalogueField } from '@/domain/catalogue/catalogueTranslation';
import {
  DEFAULT_SEEDBED_SURVIVAL,
  referenceSections,
  seedbedSurvivalKey,
  validSeedbedGrowingDays,
  validSeedbedSurvival,
} from '@/domain/catalogue/referenceModel';
import type { ReferenceData, Field } from '@/domain/catalogue/referenceModel';
import { MAX_NOTES_LENGTH, MAX_NAME_LENGTH } from '@/domain/fieldLimits';
import { catalogueErrorMessage } from '@/features/catalogue/api/catalogueErrors';
import { loadCatalogue } from '@/features/catalogue/api/catalogueRepository';
import { CatalogueBack } from '@/features/catalogue/components/CatalogueBack';
import { CatalogueLanguageField } from '@/features/catalogue/localization/components/CatalogueLanguageField';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import { stageCataloguePhoto } from '@/features/catalogue/photos/api/cataloguePhotoRepository';
import { saveCropEditor } from '@/features/catalogue/plants/api/cropEditorRepository';
import { createCropDraft } from '@/features/catalogue/plants/utils/cropEditor';
import type { CropDraft, EditorRow, RelationshipTable } from '@/features/catalogue/plants/utils/cropEditor';
import { loadReferenceData } from '@/features/catalogue/reference/api/referenceRepository';
import { MonthField } from '@/features/catalogue/reference/components/MonthField';
import { referenceText } from '@/features/catalogue/reference/utils/referenceText';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useFormLeave } from '@/shared/navigation/workspaceNavigationContext';
import { PhotoField } from '@/shared/photos/PhotoField';
import { downloadPhoto } from '@/shared/photos/photoRepository';
import { photoError } from '@/shared/photos/photoStorage';
import { usePhotoDraft } from '@/shared/photos/usePhotoDraft';
import { Button } from '@/shared/ui/Button';
import { subduedText, faintText, fieldGroup } from '@/shared/ui/classNames';
import { ErrorText } from '@/shared/ui/ErrorText';
import { useScopedId, useFieldPrefix } from '@/shared/ui/FieldScope';
import { Hint } from '@/shared/ui/Hint';
import { NumberField } from '@/shared/ui/NumberField';
import { SelectField } from '@/shared/ui/SelectField';
import { TextField } from '@/shared/ui/TextField';

import { RelationshipLists } from './RelationshipLists';

type Props = {
  userId: string;
  cropId: string;
  cultivarId?: string;
  name: string;
  onBack: () => void;
  onEditingChange?: (editing: boolean) => void;
  navigation?: (catalogue: Catalogue) => ReactNode;
  onReady?: () => void;
};

export function CropGuidancePanel({
  userId,
  cropId,
  cultivarId,
  name,
  onBack,
  onEditingChange,
  navigation,
  onReady,
}: Props) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const fieldPrefix = useFieldPrefix();
  const detailHeading = useRef<HTMLHeadingElement>(null);
  const text = (value: string) => referenceText(t, value);
  const [loaded, setLoaded] = useState<{ data: ReferenceData; catalogue: Catalogue; initial: CropDraft }>();
  const [draft, setDraft] = useState<CropDraft>();
  const [attempt, setAttempt] = useState(0);
  const photo = usePhotoDraft();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [needsRefresh, setNeedsRefresh] = useState(false);
  const busy = useRef(false);
  const dirty = !!draft && !!loaded && (JSON.stringify(draft) !== JSON.stringify(loaded.initial) || photo.dirty);
  const formRef = useFormLeave({
    dirty,
    pending,
    submit,
    discard: () => {
      photo.change();
      if (loaded) setDraft(structuredClone(loaded.initial));
    },
  });
  useEffect(() => {
    if (loaded) {
      detailHeading.current?.focus({ preventScroll: true });
      onReady?.();
    }
  }, [!!loaded, cropId, cultivarId, onReady]);
  useEffect(() => {
    onEditingChange?.(dirty || pending);
    return () => onEditingChange?.(false);
  }, [dirty, pending, onEditingChange]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  useEffect(() => {
    let alive = true;
    setError('');
    setLoaded(undefined);
    setDraft(undefined);
    void Promise.all([loadReferenceData(userId), loadCatalogue(userId)])
      .then(([data, catalogue]) => {
        if (!alive) return;
        const initial = createCropDraft(data, catalogue, cropId, cultivarId);
        setLoaded({ data, catalogue, initial });
        setDraft(structuredClone(initial));
      })
      .catch((e) => {
        if (alive) setError(catalogueErrorMessage(e, t));
      });
    return () => {
      alive = false;
    };
  }, [userId, cropId, cultivarId, attempt]);
  if (!loaded || !draft)
    return (
      <div className="space-y-3">
        <p role={error ? 'alert' : 'status'}>{error || t('catalogue.loadingReference')}</p>
        <CatalogueBack onBack={onBack} />
        {error && <Button onClick={() => setAttempt(attempt + 1)}>{t('catalogue.refresh')}</Button>}
      </div>
    );
  const { data, catalogue, initial } = loaded;
  const admin = data.isAdmin && catalogue.isAdmin;
  const crop = data.plant_types.find((row) => row.id === cropId)!;
  const owner = cultivarId ? data.plant_cultivars.find((row) => row.id === cultivarId)! : crop;
  const family = data.plant_families.find((row) => row.id === (cultivarId ? crop.family_id : draft.details.family_id));
  const targetChoices = [
    ...catalogue.plants.map((row) => ({
      value: `plant:${row.id}`,
      label: display.name('plant_types', row),
      familyId: row.id === cropId ? family?.id : row.familyId,
    })),
    ...data.plant_cultivars.map((row) => {
      const parent = data.plant_types.find((item) => item.id === row.plant_type_id);
      return {
        value: `cultivar:${row.id}`,
        label: `${parent ? display.field('plant_types', { id: parent.id }, 'name', String(parent.name)) : ''} · ${display.field('plant_cultivars', { id: row.id }, 'name', String(row.name))}`,
        familyId: row.plant_type_id === cropId ? family?.id : (parent?.family_id as string | undefined),
      };
    }),
    ...catalogue.families.map((row) => ({
      value: `family:${row.id}`,
      label: `${display.name('plant_families', row)} · ${t('catalogue.label.family')}`,
      familyId: row.id,
    })),
  ];
  function changeDetails(key: string, value: string) {
    setMessage('');
    setDraft((current) => current && { ...current, details: { ...current.details, [key]: value } });
  }
  function changeRow(key: string, values: Partial<EditorRow>) {
    setMessage('');
    setDraft(
      (current) =>
        current && { ...current, rows: current.rows.map((row) => (row.key === key ? { ...row, ...values } : row)) },
    );
  }
  function valueChanged(row: EditorRow, key: string, value: string) {
    changeRow(row.key, { values: { ...row.values, [key]: value } });
  }
  function addCalendarActivity() {
    const values = {
      calendar_profile_id: data.calendar_profiles[0]?.id ?? '',
      activity: 'direct_sowing',
      planting_method: 'seed',
      notes: '',
    };
    setMessage('');
    setDraft(
      (current) =>
        current && {
          ...current,
          rows: [
            ...current.rows,
            {
              key: crypto.randomUUID(),
              table: 'plant_calendar_entries',
              values,
              inherited: false,
              removed: false,
              windows: [],
            },
          ],
        },
    );
  }
  function remove(row: EditorRow) {
    if (row.original) changeRow(row.key, { removed: true });
    else setDraft((current) => current && { ...current, rows: current.rows.filter((item) => item.key !== row.key) });
  }
  function field(
    spec: Field,
    values: Record<string, string>,
    change: (key: string, value: string) => void,
    prefix: string,
    inherited?: unknown,
  ) {
    const draftRow = draft?.rows.find((row) => row.key === prefix);
    const ownRow = prefix === 'details' ? owner : draftRow?.original;
    const sourceRow = ownRow ?? draftRow?.source ?? (prefix === 'care' ? baseCare : undefined);
    const entity = prefix === 'details' ? (cultivarId ? 'plant_cultivars' : 'plant_types') : draftRow?.table;
    const original = values[spec.key] ?? '';
    const value =
      !admin && sourceRow && entity && isTranslatableCatalogueField(entity, spec.key) && (ownRow || draftRow?.source)
        ? display.field(entity, { id: sourceRow.id, version: sourceRow.version }, spec.key, original)
        : original;
    const props = {
      id: `${fieldPrefix}${prefix}-${spec.key}`,
      label: t(spec.label),
      value,
      required: spec.required,
      disabled: !admin || pending || needsRefresh,
    };
    const inheritedLabel =
      inherited === ''
        ? ''
        : inherited == null
          ? t('catalogue.label.unknown')
          : typeof inherited === 'boolean'
            ? t(inherited ? 'catalogue.label.yes' : 'catalogue.label.no')
            : text(String(inherited));
    const emptyLabel = cultivarId ? `${t('catalogue.useCrop')}: ${inheritedLabel}` : t('catalogue.label.unknown');
    if (spec.key === 'moon_preference')
      return (
        <SelectField key={spec.key} {...props} onChange={(event) => change(spec.key, event.target.value)}>
          {cultivarId && (
            <option value="">
              {t('planning.inheritMoon', {
                phase: t(moonPreferenceLabels[inherited === 'waxing' || inherited === 'waning' ? inherited : 'any']),
              })}
            </option>
          )}
          {moonPreferences.map((phase) => (
            <option key={phase} value={phase}>
              {t(moonPreferenceLabels[phase])}
            </option>
          ))}
        </SelectField>
      );
    let choices = spec.choices?.map((value) => ({ value, label: text(value) }));
    if (spec.reference)
      choices = data[spec.reference].map((row) => ({
        value: row.id,
        label: display.field(spec.reference!, { id: row.id }, 'name', String(row.name)),
      }));
    if (spec.type === 'boolean')
      choices = [
        { value: 'true', label: t('catalogue.label.yes') },
        { value: 'false', label: t('catalogue.label.no') },
      ];
    if (choices)
      return (
        <SelectField key={spec.key} {...props} onChange={(e) => change(spec.key, e.target.value)}>
          {(!spec.required || spec.reference) && (
            <option value="">{spec.required ? t('catalogue.label.choose') : emptyLabel}</option>
          )}
          {choices.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </SelectField>
      );
    const placeholder =
      inherited == null || inherited === ''
        ? spec.key === seedbedSurvivalKey
          ? t('planning.seedbedSurvivalDefault', { rate: DEFAULT_SEEDBED_SURVIVAL })
          : ''
        : `${t('catalogue.inherited')}: ${inheritedLabel}`;
    if (spec.type === 'number')
      return (
        <NumberField
          key={spec.key}
          {...props}
          unit=""
          min={spec.min}
          max={spec.max}
          step={spec.step ?? 'any'}
          placeholder={placeholder}
          onChange={(e) => change(spec.key, e.target.value)}
        />
      );
    const inheritedWatering =
      spec.key === 'watering_notes' && cultivarId && !original && care.original?.watering_notes == null
        ? baseCare
        : undefined;
    const languageRow = inheritedWatering ?? sourceRow;
    const editsOriginal = admin && !!ownRow && !inheritedWatering;
    const languageTarget = {
      entity: entity ?? '',
      current: languageRow,
      field: spec.key,
      label: props.label,
      sourceValue: editsOriginal ? original : String(languageRow?.[spec.key] ?? original),
      disabled: pending || needsRefresh,
      readOnly: !editsOriginal,
    };
    if (spec.key.includes('notes'))
      return (
        <CatalogueLanguageField
          key={spec.key}
          {...languageTarget}
          className="sm:col-span-2"
          showPreview={admin && !!draftRow?.source}
        >
          <label htmlFor={props.id} className="block space-y-2 text-sm font-medium sm:col-span-2">
            <span>{props.label}</span>
            <textarea
              {...props}
              aria-label={props.label}
              maxLength={MAX_NOTES_LENGTH}
              rows={3}
              placeholder={placeholder}
              className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-base font-normal outline-none focus-visible:ring-2 focus-visible:ring-green-600 dark:border-stone-700 dark:bg-stone-950"
              onChange={(e) => change(spec.key, e.target.value)}
            />
          </label>
        </CatalogueLanguageField>
      );
    return (
      <CatalogueLanguageField key={spec.key} {...languageTarget}>
        <TextField
          {...props}
          maxLength={spec.key === 'name' ? MAX_NAME_LENGTH : MAX_SCIENTIFIC_NAME_LENGTH}
          placeholder={placeholder}
          onChange={(e) => change(spec.key, e.target.value)}
        />
      </CatalogueLanguageField>
    );
  }
  const baseCare = data.plant_guidance.find((row) => row.plant_type_id === cropId && !row.cultivar_id);
  const care = draft.rows.find((row) => row.table === 'plant_guidance')!;
  const cropOnlyFields: Field[] = [
    { key: 'family_id', label: 'catalogue.label.family', required: true, choices: [] },
    { key: 'scientific_name', label: 'catalogue.scientificName' },
  ];
  const detailFields: Field[] = [
    { key: 'name', label: 'catalogue.label.name', required: true },
    ...(cultivarId ? [] : cropOnlyFields),
    ...referenceSections.plant_cultivars.fields.filter((item) => !['name', 'plant_type_id'].includes(item.key)),
  ];
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current || !admin || !dirty || needsRefresh || photo.blocked) return;
    if (!validSeedbedGrowingDays(care.values)) {
      setError(t('planning.seedbedGrowingDaysInvalid'));
      return;
    }
    if (!validSeedbedSurvival(care.values)) {
      setError(t('planning.seedbedSurvivalInvalid'));
      return;
    }
    busy.current = true;
    setPending(true);
    setError('');
    setMessage('');
    try {
      const photoPath = cultivarId ? await photo.resolve(stageCataloguePhoto) : undefined;
      await saveCropEditor(cropId, cultivarId, owner.version, crop.version, draft, initial, photoPath);
      setNeedsRefresh(true);
      return await refreshSaved();
    } catch (problem) {
      const imageError = photoError(problem);
      setError(imageError ? t(imageError) : catalogueErrorMessage(problem, t));
    } finally {
      busy.current = false;
      setPending(false);
    }
  }
  async function refreshSaved() {
    try {
      const [data, catalogue] = await Promise.all([loadReferenceData(userId), loadCatalogue(userId)]);
      const initial = createCropDraft(data, catalogue, cropId, cultivarId);
      setLoaded({ data, catalogue, initial });
      setDraft(structuredClone(initial));
      photo.change();
      setNeedsRefresh(false);
      setError('');
      setMessage(t('catalogue.savedAll'));
      return true;
    } catch {
      setError(t('translation.savedRefreshFailed'));
      return false;
    }
  }
  function rowHeader(row: EditorRow, label: string) {
    const before = initial.rows.find((item) => item.key === row.key);
    const changed =
      row.inherited &&
      before &&
      (JSON.stringify(row.values) !== JSON.stringify(before.values) ||
        JSON.stringify(row.windows) !== JSON.stringify(before.windows));
    return (
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-medium">
          {label}
          {row.inherited && (
            <span className="ml-2 rounded-full bg-stone-100 px-2 py-1 text-xs font-normal text-stone-600 dark:bg-stone-800 dark:text-stone-300">
              {t(changed ? 'catalogue.unsavedOverride' : 'catalogue.inherited')}
            </span>
          )}
        </span>
        {admin && !row.inherited && (
          <button
            type="button"
            disabled={pending || needsRefresh}
            aria-label={t('catalogue.removeNamed', { name: label })}
            className="min-h-10 cursor-pointer text-sm text-red-700 underline dark:text-red-400"
            onClick={() => remove(row)}
          >
            {t('catalogue.remove')}
          </button>
        )}
      </div>
    );
  }
  function relationships(table: RelationshipTable) {
    return (
      <RelationshipLists
        table={table}
        draft={draft!}
        initial={initial}
        targets={targetChoices}
        editable={admin}
        pending={pending || needsRefresh}
        rotationFamilyId={table === 'rotation_rules' ? family?.id : undefined}
        onChange={(next) => {
          setMessage('');
          setDraft(next);
        }}
      />
    );
  }
  return (
    <form ref={formRef} onSubmit={submit} className="space-y-5 pb-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <CatalogueBack onBack={onBack} disabled={pending} />
        <span className={faintText}>
          {cultivarId
            ? `${t('catalogue.label.cultivar')} · ${display.field('plant_types', { id: crop.id, version: crop.version }, 'name', String(crop.name))}`
            : `${t('catalogue.label.crop')} · ${family ? display.field('plant_families', { id: family.id, version: family.version }, 'name', String(family.name)) : ''}`}
        </span>
      </div>
      <div>
        <h3 ref={detailHeading} tabIndex={-1} className="text-2xl font-semibold tracking-tight">
          {display.field(
            cultivarId ? 'plant_cultivars' : 'plant_types',
            { id: owner.id },
            'name',
            String(owner.name ?? name),
          )}
        </h3>
        <p className="mt-1 text-sm text-stone-500 dark:text-stone-400">
          {admin ? t('catalogue.editPageHint') : t('catalogue.readPageHint')}
        </p>
      </div>
      {navigation && <fieldset disabled={pending || needsRefresh}>{navigation(catalogue)}</fieldset>}
      {cultivarId && (
        <p className="rounded-lg bg-green-50 p-3 text-sm text-green-900 dark:bg-green-950 dark:text-green-200">
          {t('catalogue.inheritPageHint')}
        </p>
      )}
      {admin && <Hint size="sm">{t('translation.editHint')}</Hint>}
      <Section id="crop-details-heading" title={t('catalogue.details')}>
        <div className="grid gap-4 sm:grid-cols-2">
          {detailFields.map((spec) => {
            if (spec.key === 'family_id')
              return (
                <SelectField
                  key={spec.key}
                  id="details-family_id"
                  label={t('catalogue.label.family')}
                  value={draft.details.family_id}
                  required
                  disabled={!admin || pending || needsRefresh}
                  onChange={(e) => changeDetails(spec.key, e.target.value)}
                >
                  <option value="">{t('catalogue.label.choose')}</option>
                  {catalogue.families.map((row) => (
                    <option key={row.id} value={row.id}>
                      {display.name('plant_families', row)}
                    </option>
                  ))}
                </SelectField>
              );
            const inheritable = [
              'plant_spacing_cm',
              'row_spacing_cm',
              'border_distance_cm',
              'living_mulch_enabled',
              'moon_preference',
            ].includes(spec.key);
            const inherited =
              cultivarId && inheritable
                ? crop[spec.key]
                : !cultivarId && spec.key.endsWith('_spacing_cm')
                  ? family?.[spec.key]
                  : undefined;
            return field(
              {
                ...spec,
                ...(spec.key === 'border_distance_cm' ? { required: !cultivarId } : {}),
                ...(spec.key === 'living_mulch_enabled' ? { required: !cultivarId } : {}),
              },
              draft.details,
              changeDetails,
              'details',
              inherited,
            );
          })}
        </div>
        {cultivarId && (
          <PhotoField
            path={typeof owner.photo_path === 'string' ? owner.photo_path : null}
            value={photo.value}
            download={downloadPhoto}
            onChange={(value) => {
              setMessage('');
              photo.change(value);
            }}
            onBlocked={photo.setBlocked}
            readOnly={!admin}
            disabled={pending || needsRefresh}
          />
        )}
      </Section>
      <Section id="crop-care-heading" title={t('translation.care')}>
        <div className="grid gap-4 sm:grid-cols-2">
          {referenceSections.plant_guidance.fields
            .filter((spec) => !spec.reference)
            .map((spec) => {
              const inherited = cultivarId ? baseCare?.[spec.key] : undefined;
              const inheritedValue =
                spec.key === 'watering_notes' && baseCare && typeof inherited === 'string'
                  ? display.field('plant_guidance', { id: baseCare.id, version: baseCare.version }, spec.key, inherited)
                  : inherited;
              return field(spec, care.values, (key, value) => valueChanged(care, key, value), 'care', inheritedValue);
            })}
        </div>
      </Section>
      <Section
        id="crop-depths-heading"
        title={t('catalogue.label.planting_depths')}
        description={t('catalogue.depthPageHint')}
      >
        <div className="space-y-3">
          {draft.rows
            .filter((row) => row.table === 'plant_depths')
            .map((row) => (
              <div
                key={row.key}
                className="grid items-start gap-3 rounded-lg bg-stone-50 p-3 sm:grid-cols-[8rem_1fr_2fr] dark:bg-stone-950"
              >
                <span className="pt-3 text-sm font-medium">{text(row.values.planting_method)}</span>
                <NumberField
                  id={`${row.key}-depth_cm`}
                  label={t('catalogue.label.depth_cm')}
                  aria-label={`${text(row.values.planting_method)} ${t('catalogue.label.depth_cm')}`}
                  unit=""
                  min={0.01}
                  step="any"
                  value={row.values.depth_cm}
                  placeholder={row.source ? `${t('catalogue.inherited')}: ${row.source.depth_cm}` : '—'}
                  disabled={!admin || pending || needsRefresh}
                  required={!!row.values.notes && !row.source}
                  onChange={(e) =>
                    changeRow(row.key, {
                      values: {
                        ...row.values,
                        depth_cm: e.target.value,
                        ...(e.target.value === '' ? { notes: '' } : {}),
                      },
                    })
                  }
                />
                <CatalogueLanguageField
                  entity="plant_depths"
                  current={row.original ?? row.source}
                  field="notes"
                  label={`${text(row.values.planting_method)} ${t('translation.notes')}`}
                  sourceValue={row.original ? row.values.notes : String(row.source?.notes ?? row.values.notes)}
                  disabled={pending || needsRefresh}
                  readOnly={!admin || !row.original}
                >
                  <TextField
                    id={`${row.key}-notes`}
                    label={t('translation.notes')}
                    aria-label={`${text(row.values.planting_method)} ${t('translation.notes')}`}
                    maxLength={MAX_NOTES_LENGTH}
                    value={
                      !admin && row.original
                        ? display.field('plant_depths', { id: row.original.id }, 'notes', row.values.notes)
                        : row.values.notes
                    }
                    placeholder={
                      row.source
                        ? display.field('plant_depths', { id: row.source.id }, 'notes', String(row.source.notes ?? ''))
                        : ''
                    }
                    disabled={!admin || pending || needsRefresh}
                    onChange={(e) => valueChanged(row, 'notes', e.target.value)}
                  />
                </CatalogueLanguageField>
              </div>
            ))}
        </div>
      </Section>
      <Section id="crop-companions-heading" title={t('catalogue.companions')}>
        {relationships('companion_rules')}
      </Section>
      <Section
        id="crop-rotation-heading"
        title={t('catalogue.label.rotation_rules')}
        description={t('catalogue.rotationPageHint')}
      >
        {relationships('rotation_rules')}
      </Section>
      <Section id="crop-calendar-heading" title={t('catalogue.label.growing_calendar')}>
        <div className="space-y-4">
          {draft.rows
            .filter((row) => row.table === 'plant_calendar_entries')
            .map((row, index) =>
              row.removed ? (
                <div key={row.key} className="flex items-center justify-between text-sm">
                  <span>{t('catalogue.willRemove')}</span>
                  <button
                    type="button"
                    disabled={pending || needsRefresh}
                    className="min-h-10 cursor-pointer underline"
                    onClick={() => changeRow(row.key, { removed: false })}
                  >
                    {t('catalogue.undo')}
                  </button>
                </div>
              ) : (
                <div key={row.key} className={fieldGroup}>
                  {rowHeader(row, `${t('catalogue.label.activity')} ${index + 1}`)}
                  <div className="grid gap-3 sm:grid-cols-2">
                    {referenceSections.plant_calendar_entries.fields
                      .filter((spec) => !['plant_type_id', 'cultivar_id'].includes(spec.key))
                      .map((spec) => field(spec, row.values, (key, value) => valueChanged(row, key, value), row.key))}
                  </div>
                  <div className="space-y-2">
                    <p className="text-sm font-medium">{t('catalogue.monthWindows')}</p>
                    {row.windows.map((window, i) => (
                      // oxlint-disable-next-line react/no-array-index-key -- the rows have no identity and every field is controlled; by position, the focus stays on the same control when a row is removed
                      <div key={i} className="grid grid-cols-[1fr_1fr_auto] items-end gap-2">
                        {(['start_month', 'end_month'] as const).map((key) => (
                          <MonthField
                            key={key}
                            id={`${row.key}-window-${i}-${key}`}
                            label={t(key === 'start_month' ? 'catalogue.startMonth' : 'catalogue.endMonth')}
                            required
                            value={window[key]}
                            disabled={!admin || pending || needsRefresh}
                            onChange={(e) =>
                              changeRow(row.key, {
                                windows: row.windows.map((item, j) =>
                                  j === i ? { ...item, [key]: Number(e.target.value) } : item,
                                ),
                              })
                            }
                          />
                        ))}
                        {admin && (
                          <button
                            type="button"
                            className="min-h-12 cursor-pointer px-2 text-sm text-red-700 dark:text-red-400"
                            disabled={pending || needsRefresh}
                            aria-label={t('catalogue.removeWindow')}
                            onClick={() => changeRow(row.key, { windows: row.windows.filter((_, j) => j !== i) })}
                          >
                            ×
                          </button>
                        )}
                      </div>
                    ))}
                    {admin && (
                      <button
                        type="button"
                        className="min-h-10 cursor-pointer text-sm text-green-800 underline dark:text-green-400"
                        disabled={pending || needsRefresh || row.windows.length >= MAX_MONTH_WINDOWS}
                        onClick={() =>
                          changeRow(row.key, { windows: [...row.windows, { start_month: 1, end_month: 1 }] })
                        }
                      >
                        + {t('catalogue.addWindow')}
                      </button>
                    )}
                  </div>
                </div>
              ),
            )}
          {!draft.rows.some((row) => row.table === 'plant_calendar_entries') && (
            <p className="text-sm text-stone-500">{t('catalogue.noEntries')}</p>
          )}
          {admin && (
            <Button type="button" variant="secondary" disabled={pending || needsRefresh} onClick={addCalendarActivity}>
              {t('catalogue.addCalendarActivity')}
            </Button>
          )}
        </div>
      </Section>
      {admin && (
        <div className="sticky bottom-0 z-10 -mx-1 space-y-2 rounded-xl border border-stone-200 bg-white p-3 shadow-lg dark:border-stone-700 dark:bg-stone-900">
          {needsRefresh && !pending && (
            <Button
              type="button"
              variant="secondary"
              onClick={async () => {
                setPending(true);
                await refreshSaved();
                setPending(false);
              }}
            >
              {t('translation.refreshSaved')}
            </Button>
          )}
          {error && <ErrorText role="alert">{error}</ErrorText>}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p role="status" className={`text-sm ${subduedText}`}>
              {pending
                ? t('catalogue.savingAll')
                : message || (dirty ? t('catalogue.unsaved') : t('catalogue.noChanges'))}
            </p>
            <div className="flex gap-2">
              {dirty && (
                <button
                  type="button"
                  disabled={pending || needsRefresh}
                  className="min-h-11 cursor-pointer px-2 text-sm text-stone-600 underline dark:text-stone-300"
                  onClick={() => {
                    photo.change();
                    setDraft(structuredClone(initial));
                    setError('');
                    setMessage('');
                  }}
                >
                  {t('catalogue.discardChanges')}
                </button>
              )}
              <div className="w-36">
                <Button type="submit" disabled={!dirty || pending || needsRefresh || photo.blocked}>
                  {t('catalogue.saveAll')}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </form>
  );
}

function Section({
  id,
  title,
  description,
  children,
}: {
  id: string;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  id = useScopedId(id);
  return (
    <section
      aria-labelledby={id}
      className="space-y-4 rounded-xl border border-stone-200 bg-white p-4 sm:p-5 dark:border-stone-800 dark:bg-stone-900"
    >
      <div>
        <h4 id={id} className="font-semibold">
          {title}
        </h4>
        {description && <p className="mt-1 text-sm text-stone-500 dark:text-stone-400">{description}</p>}
      </div>
      {children}
    </section>
  );
}
