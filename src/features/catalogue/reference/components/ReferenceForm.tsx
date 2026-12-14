import { useState } from 'react';
import type { FormEvent } from 'react';

import { MAX_MONTH_WINDOWS } from '@/domain/catalogue/calendarMonths';
import { moonPreferenceLabels, moonPreferences } from '@/domain/catalogue/catalogue';
import { referenceSections, validSeedbedGrowingDays, validSeedbedSurvival } from '@/domain/catalogue/referenceModel';
import type { Field, ReferenceData, ReferenceRow, ReferenceTable } from '@/domain/catalogue/referenceModel';
import { MAX_NAME_LENGTH, MAX_NOTES_LENGTH } from '@/domain/fieldLimits';
import { catalogueErrorMessage } from '@/features/catalogue/api/catalogueErrors';
import { CatalogueBack } from '@/features/catalogue/components/CatalogueBack';
import { CatalogueLanguageField } from '@/features/catalogue/localization/components/CatalogueLanguageField';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import { stageCataloguePhoto } from '@/features/catalogue/photos/api/cataloguePhotoRepository';
import { saveReference } from '@/features/catalogue/reference/api/referenceRepository';
import { referenceText } from '@/features/catalogue/reference/utils/referenceText';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useFormLeave } from '@/shared/navigation/workspaceNavigationContext';
import { PhotoField } from '@/shared/photos/PhotoField';
import { downloadPhoto } from '@/shared/photos/photoRepository';
import { photoError } from '@/shared/photos/photoStorage';
import { usePhotoDraft } from '@/shared/photos/usePhotoDraft';
import { Button } from '@/shared/ui/Button';
import { NumberField } from '@/shared/ui/NumberField';
import { SelectField } from '@/shared/ui/SelectField';
import { TextField } from '@/shared/ui/TextField';

import { MonthField } from './MonthField';

export function ReferenceForm({
  table,
  data,
  current,
  initial,
  fixedValues = {},
  cancelLabel,
  onCancel,
  onSaved,
}: {
  table: ReferenceTable;
  data: ReferenceData;
  current?: ReferenceRow;
  initial?: ReferenceRow;
  fixedValues?: Record<string, string>;
  cancelLabel?: string;
  onCancel: () => void;
  onSaved: (row: ReferenceRow) => void;
}) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const text = (value: string) => referenceText(t, value);
  const spec = referenceSections[table];
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      spec.fields.map((field) => {
        let value = fixedValues[field.key] ?? (current ?? initial)?.[field.key];
        if (field.key.endsWith('_target') && (current || initial) && !(field.key in fixedValues)) {
          const prefix = field.key.startsWith('current') ? 'current' : 'previous';
          const source = (current ?? initial)!;
          value = source[`${prefix}_cultivar_id`]
            ? `cultivar:${source[`${prefix}_cultivar_id`]}`
            : source[`${prefix}_family_id`]
              ? `family:${source[`${prefix}_family_id`]}`
              : `plant:${source[`${prefix}_plant_type_id`]}`;
        }
        return [
          field.key,
          value == null ? (field.required && field.choices?.length === 1 ? field.choices[0] : '') : String(value),
        ];
      }),
    ),
  );
  const [windows, setWindows] = useState(() =>
    data.calendar_windows
      .filter((row) => row.calendar_entry_id === (current ?? initial)?.id)
      .map((row) => ({ start_month: Number(row.start_month), end_month: Number(row.end_month) })),
  );
  const photo = usePhotoDraft();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [savedEntry, setSavedEntry] = useState(current);
  const [message, setMessage] = useState('');
  const [originalFields, setOriginalFields] = useState(() => JSON.stringify([values, windows]));
  const formRef = useFormLeave({
    dirty: JSON.stringify([values, windows]) !== originalFields || photo.dirty,
    pending,
    submit,
    discard: onCancel,
  });
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || photo.blocked) return;
    if (table === 'plant_guidance' && !validSeedbedGrowingDays(values)) {
      setError(t('planning.seedbedGrowingDaysInvalid'));
      return;
    }
    if (table === 'plant_guidance' && !validSeedbedSurvival(values)) {
      setError(t('planning.seedbedSurvivalInvalid'));
      return;
    }
    setPending(true);
    setError('');
    try {
      const payload: Record<string, unknown> = {};
      for (const field of spec.fields) {
        const value = values[field.key].trim();
        if (field.key.endsWith('_target')) {
          const prefix = field.key.startsWith('current') ? 'current' : 'previous';
          const [kind, id] = value.split(':');
          payload[`${prefix}_family_id`] = kind === 'family' ? id : null;
          payload[`${prefix}_plant_type_id`] = kind === 'plant' ? id : null;
          payload[`${prefix}_cultivar_id`] = kind === 'cultivar' ? id : null;
        } else
          payload[field.key] =
            value === ''
              ? ['notes', 'name'].includes(field.key)
                ? ''
                : null
              : field.type === 'number'
                ? Number(value)
                : field.type === 'boolean'
                  ? value === 'true'
                  : value;
      }
      if (table === 'plant_cultivars' && photo.dirty) payload.photo_path = await photo.resolve(stageCataloguePhoto);
      const saved = await saveReference(table, payload, savedEntry, windows);
      photo.change();
      setSavedEntry(saved);
      setOriginalFields(JSON.stringify([values, windows]));
      setMessage(t('translation.catalogueSaved'));
      onSaved(saved);
      return true;
    } catch (e) {
      const imageError = photoError(e);
      setError(imageError ? t(imageError) : catalogueErrorMessage(e, t));
    } finally {
      setPending(false);
    }
  }
  function change(field: Field, value: string) {
    setValues((previous) => ({
      ...previous,
      [field.key]: value,
      ...(field.key === 'plant_type_id' && 'cultivar_id' in previous ? { cultivar_id: '' } : {}),
    }));
  }
  return (
    <form ref={formRef} className="space-y-3" onSubmit={submit}>
      <CatalogueBack onBack={onCancel} disabled={pending} label={cancelLabel} />
      <h3 className="font-semibold">{t(spec.label)}</h3>
      {['plant_cultivars', 'plant_guidance', 'plant_depths', 'plant_calendar_entries'].includes(table) && (
        <p className="text-sm">{t('catalogue.inheritance')}</p>
      )}
      {spec.fields
        .filter((field) => !(field.key in fixedValues))
        .map((field) => {
          const props = {
            id: `reference-${field.key}`,
            label: t(field.label),
            value: values[field.key],
            required: field.required,
            disabled: pending,
          };
          if (field.key === 'moon_preference')
            return (
              <SelectField key={field.key} {...props} onChange={(event) => change(field, event.target.value)}>
                <option value="">{t('catalogue.useCrop')}</option>
                {moonPreferences.map((phase) => (
                  <option key={phase} value={phase}>
                    {t(moonPreferenceLabels[phase])}
                  </option>
                ))}
              </SelectField>
            );
          let choices = field.choices?.map((value) => ({ value, label: text(value) }));
          if (field.reference)
            choices = data[field.reference]
              .filter((row) => field.reference !== 'plant_cultivars' || row.plant_type_id === values.plant_type_id)
              .map((row) => ({
                value: row.id,
                label: display.field(field.reference!, { id: row.id }, 'name', String(row.name)),
              }));
          if (field.type === 'boolean')
            choices = [
              { value: 'true', label: t('catalogue.label.yes') },
              { value: 'false', label: t('catalogue.label.no') },
            ];
          if (field.key.endsWith('_target')) {
            const targets = [
              { entity: 'plant_families', kind: 'family', label: 'catalogue.label.family' },
              { entity: 'plant_cultivars', kind: 'cultivar', label: 'catalogue.label.cultivar' },
              { entity: 'plant_types', kind: 'plant', label: 'catalogue.label.crop' },
            ] as const;
            choices = targets.flatMap(({ entity, kind, label }) =>
              data[entity].map((row) => ({
                value: `${kind}:${row.id}`,
                label: `${display.field(entity, { id: row.id, version: row.version }, 'name', String(row.name))} · ${t(label)}`,
              })),
            );
          }
          if (choices)
            return (
              <SelectField key={field.key} {...props} onChange={(e) => change(field, e.target.value)}>
                <option value="">
                  {t(field.required ? 'catalogue.label.choose' : 'catalogue.label.inherit_or_unknown')}
                </option>
                {choices.map((choice) => (
                  <option key={choice.value} value={choice.value}>
                    {choice.label}
                  </option>
                ))}
              </SelectField>
            );
          if (field.type === 'number')
            return (
              <NumberField
                unit=""
                key={field.key}
                {...props}
                min={field.min}
                max={field.max}
                step={field.step ?? 'any'}
                onChange={(e) => change(field, e.target.value)}
              />
            );
          return (
            <CatalogueLanguageField
              key={field.key}
              entity={table}
              current={savedEntry}
              field={field.key}
              label={props.label}
              sourceValue={values[field.key]}
              disabled={pending}
            >
              <TextField
                {...props}
                maxLength={field.key === 'name' ? MAX_NAME_LENGTH : MAX_NOTES_LENGTH}
                onChange={(e) => change(field, e.target.value)}
              />
            </CatalogueLanguageField>
          );
        })}
      {table === 'plant_cultivars' && (
        <PhotoField
          path={typeof savedEntry?.photo_path === 'string' ? savedEntry.photo_path : null}
          value={photo.value}
          download={downloadPhoto}
          onChange={(value) => {
            setMessage('');
            photo.change(value);
          }}
          onBlocked={photo.setBlocked}
          disabled={pending}
        />
      )}
      {table === 'plant_calendar_entries' && (
        <fieldset className="space-y-2">
          <legend>{t('catalogue.monthWindows')}</legend>
          {windows.map((window, index) => (
            // oxlint-disable-next-line react/no-array-index-key -- the rows have no identity and every field is controlled; by position, the focus stays on the same control when a row is removed
            <div key={index} className="grid grid-cols-2 items-end gap-2">
              {(['start_month', 'end_month'] as const).map((key) => (
                <MonthField
                  key={key}
                  id={`window-${index}-${key}`}
                  label={t(key === 'start_month' ? 'catalogue.startMonth' : 'catalogue.endMonth')}
                  required
                  disabled={pending}
                  value={String(window[key])}
                  onChange={(e) =>
                    setWindows(
                      windows.map((item, i) => (i === index ? { ...item, [key]: Number(e.target.value) } : item)),
                    )
                  }
                />
              ))}
              <Button
                type="button"
                variant="secondary"
                disabled={pending}
                onClick={() => setWindows(windows.filter((_, i) => i !== index))}
              >
                {t('catalogue.removeWindow')}
              </Button>
            </div>
          ))}
          <Button
            type="button"
            variant="secondary"
            disabled={pending || windows.length >= MAX_MONTH_WINDOWS}
            onClick={() => setWindows([...windows, { start_month: 1, end_month: 1 }])}
          >
            {t('catalogue.addWindow')}
          </Button>
          <p className="text-sm">{t('catalogue.noWindows')}</p>
        </fieldset>
      )}
      <p role="alert">{error}</p>
      <p role="status" className="text-sm empty:hidden">
        {message}
      </p>
      <div data-phone-form-actions>
        <Button type="submit" disabled={pending || photo.blocked}>
          {t('catalogue.save')}
        </Button>
      </div>
    </form>
  );
}
