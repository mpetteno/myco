import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';

import type { Catalogue } from '@/domain/catalogue/catalogue';
import type { SeedMixture, SeedMixtureComponent, SeedMixtureDetails } from '@/domain/catalogue/seedMixture';
import { validateSeedMixture, MAX_MIXTURE_COMPONENTS } from '@/domain/catalogue/seedMixture';
import { MAX_NOTES_LENGTH, MAX_NAME_LENGTH } from '@/domain/fieldLimits';
import { CatalogueBack } from '@/features/catalogue/CatalogueBack';
import { CatalogueDescription } from '@/features/catalogue/CatalogueDescription';
import { CatalogueEntryRow } from '@/features/catalogue/CatalogueEntryRow';
import { catalogueErrorMessage } from '@/features/catalogue/catalogueErrors';
import { CatalogueRemovalDialog } from '@/features/catalogue/CatalogueRemovalDialog';
import { removeCatalogueEntry } from '@/features/catalogue/catalogueRemovalRepository';
import { loadCatalogue } from '@/features/catalogue/catalogueRepository';
import { CatalogueLanguageField } from '@/features/catalogue/localization/CatalogueLanguageField';
import { useCatalogueText } from '@/features/catalogue/localization/CatalogueTranslationsProvider';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useFormLeave } from '@/shared/navigation/WorkspaceNavigation';
import { Button } from '@/shared/ui/Button';
import { fieldGroup } from '@/shared/ui/classNames';
import { ErrorText } from '@/shared/ui/ErrorText';
import { Hint } from '@/shared/ui/Hint';
import { NumberField } from '@/shared/ui/NumberField';
import { SMALLEST_POSITIVE_AMOUNT } from '@/shared/ui/numberInput';
import { SelectField } from '@/shared/ui/SelectField';
import { TextField } from '@/shared/ui/TextField';
import { FULL_PERCENT } from '@/shared/units/percent';

import { loadSeedMixtures, saveSeedMixture } from './seedMixtureRepository';

export function SeedMixturePanel({
  userId,
  onEditingChange,
}: {
  userId: string;
  onEditingChange?: (editing: boolean) => void;
}) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const [removing, setRemoving] = useState<SeedMixture>();
  const [message, setMessage] = useState('');
  const [data, setData] = useState<{ catalogue: Catalogue; mixtures: readonly SeedMixture[] }>();
  const [editing, setEditing] = useState<{ current?: SeedMixture }>();
  const [error, setError] = useState(''),
    [search, setSearch] = useState(''),
    [attempt, setAttempt] = useState(0);
  useEffect(() => {
    onEditingChange?.(!!editing || !!removing);
    return () => onEditingChange?.(false);
  }, [editing, removing, onEditingChange]);
  useEffect(() => {
    let alive = true;
    setData(undefined);
    setError('');
    setRemoving(undefined);
    void Promise.all([loadCatalogue(userId), loadSeedMixtures()])
      .then(([catalogue, mixtures]) => {
        if (alive) setData({ catalogue, mixtures });
      })
      .catch((problem) => {
        if (alive) setError(catalogueErrorMessage(problem, t));
      });
    return () => {
      alive = false;
    };
  }, [userId, attempt]);
  if (!data)
    return (
      <div className="space-y-3">
        <p role={error ? 'alert' : 'status'}>{error || t('translation.loadingMixtures')}</p>
        {error && <Button onClick={() => setAttempt(attempt + 1)}>{t('translation.retry')}</Button>}
      </div>
    );
  const { catalogue, mixtures } = data;
  if (editing)
    return (
      <SeedMixtureForm
        readOnly={!catalogue.isAdmin}
        catalogue={catalogue}
        current={editing.current}
        onCancel={() => setEditing(undefined)}
        onSave={async (details) => {
          const id = await saveSeedMixture(details, editing.current);
          return async () => {
            const mixtures = await loadSeedMixtures();
            const saved = mixtures.find((item) => item.id === id);
            if (!saved) throw new Error(t('catalogue.mixtureUnavailable'));
            setData({ catalogue, mixtures });
            setEditing({ current: saved });
          };
        }}
      />
    );
  const name = (mixture: SeedMixture) => display.name('seed_mixtures', mixture);
  const matches = mixtures
    .filter((mixture) =>
      `${mixture.name} ${name(mixture)} ${display.field('seed_mixtures', mixture.id, 'notes', mixture.notes)}`
        .toLocaleLowerCase(locale)
        .includes(search.trim().toLocaleLowerCase(locale)),
    )
    .sort((a, b) => name(a).localeCompare(name(b), locale));
  return (
    <div className="space-y-4">
      {catalogue.isAdmin && removing && (
        <CatalogueRemovalDialog
          name={name(removing)}
          onCancel={() => setRemoving(undefined)}
          onRemove={() => removeCatalogueEntry('seed_mixture', removing)}
          onRemoved={() => {
            setData(
              (current) =>
                current && { ...current, mixtures: current.mixtures.filter((item) => item.id !== removing.id) },
            );
            setRemoving(undefined);
            setMessage(t('catalogue.removed'));
          }}
        />
      )}
      <p role="status" className="text-sm empty:hidden">
        {message}
      </p>
      <CatalogueDescription isAdmin={catalogue.isAdmin} />
      <Hint size="sm" className="leading-relaxed">
        {t('catalogue.mixtureGuidance')}
      </Hint>
      <TextField
        id="mixture-search"
        label={t('translation.searchMixtures')}
        type="search"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
      {catalogue.isAdmin && (
        <Button disabled={!catalogue.plants.length} onClick={() => setEditing({})}>
          {t('translation.addMixture')}
        </Button>
      )}
      <ul className="space-y-3">
        {matches.map((mixture) => (
          <CatalogueEntryRow
            key={mixture.id}
            title={display.name('seed_mixtures', mixture)}
            actions={
              <>
                <Button
                  variant="secondary"
                  aria-label={t(catalogue.isAdmin ? 'translation.editNamed' : 'translation.viewNamed', {
                    name: display.name('seed_mixtures', mixture),
                  })}
                  onClick={() => setEditing({ current: mixture })}
                >
                  {t(catalogue.isAdmin ? 'catalogue.edit' : 'translation.view')}
                </Button>
                {catalogue.isAdmin && (
                  <Button
                    type="button"
                    variant="danger"
                    aria-label={t('catalogue.removeNamed', { name: name(mixture) })}
                    onClick={() => setRemoving(mixture)}
                  >
                    {t('catalogue.remove')}
                  </Button>
                )}
              </>
            }
          />
        ))}
      </ul>
      {!matches.length && <p className="text-sm">{t('translation.noMixtures')}</p>}
      <Button variant="secondary" onClick={() => setAttempt(attempt + 1)}>
        {t('catalogue.refresh')}
      </Button>
    </div>
  );
}
function SeedMixtureForm({
  catalogue,
  current,
  onCancel,
  onSave,
  readOnly = false,
}: {
  catalogue: Catalogue;
  current?: SeedMixture;
  onCancel: () => void;
  readOnly?: boolean;
  onSave: (details: SeedMixtureDetails) => Promise<() => Promise<void>>;
}) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const [name, setName] = useState(current?.name ?? ''),
    [notes, setNotes] = useState(current?.notes ?? '');
  const [components, setComponents] = useState<readonly SeedMixtureComponent[]>(() =>
    current
      ? structuredClone(current.components)
      : [{ plantTypeId: catalogue.plants[0]?.id ?? '', cultivarId: null, percentage: 100 }],
  );
  const [pending, setPending] = useState(false),
    [error, setError] = useState('');
  function update(index: number, values: Partial<SeedMixtureComponent>) {
    setComponents((items) => items.map((item, i) => (i === index ? { ...item, ...values } : item)));
  }
  const [refresh, setRefresh] = useState<() => Promise<void>>();
  const [message, setMessage] = useState('');
  const [originalFields, setOriginalFields] = useState(() => JSON.stringify([name, notes, components]));
  const formRef = useFormLeave({
    dirty: !readOnly && JSON.stringify([name, notes, components]) !== originalFields,
    pending,
    submit,
    discard: onCancel,
  });
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || readOnly || refresh) return;
    const details = { name, notes, components },
      problem = validateSeedMixture(details, t);
    if (problem) {
      setError(problem);
      return;
    }
    setPending(true);
    setError('');
    try {
      const reload = await onSave(details);
      setRefresh(() => reload);
      setOriginalFields(JSON.stringify([name, notes, components]));
      try {
        await reload();
        setRefresh(undefined);
        setMessage(t('translation.catalogueSaved'));
        return true;
      } catch {
        setError(t('translation.savedRefreshFailed'));
      }
    } catch (failure) {
      setError(catalogueErrorMessage(failure, t));
    } finally {
      setPending(false);
    }
  }
  return (
    <form ref={formRef} className="space-y-4" onSubmit={submit}>
      <CatalogueBack onBack={onCancel} disabled={pending} />
      <h3 className="font-semibold">
        {readOnly ? t('translation.seedMixture') : current ? t('translation.editMixture') : t('translation.addMixture')}
      </h3>
      {!readOnly && <Hint size="sm">{t('translation.editHint')}</Hint>}
      <CatalogueLanguageField
        entity={'seed_mixtures'}
        current={current}
        field="name"
        label={t('catalogue.label.name')}
        sourceValue={name}
        disabled={pending || !!refresh}
        readOnly={readOnly}
      >
        <TextField
          id="mixture-name"
          label={t('catalogue.label.name')}
          required
          maxLength={MAX_NAME_LENGTH}
          value={readOnly && current ? display.name('seed_mixtures', current) : name}
          disabled={pending || readOnly || !!refresh}
          onChange={(event) => setName(event.target.value)}
        />
      </CatalogueLanguageField>
      <CatalogueLanguageField
        entity={'seed_mixtures'}
        current={current}
        field="notes"
        label={t('translation.notesOptional')}
        sourceValue={notes}
        disabled={pending || !!refresh}
        readOnly={readOnly}
      >
        <TextField
          id="mixture-notes"
          label={t('translation.notesOptional')}
          maxLength={MAX_NOTES_LENGTH}
          value={readOnly && current ? display.field('seed_mixtures', current.id, 'notes', notes) : notes}
          disabled={pending || readOnly || !!refresh}
          onChange={(event) => setNotes(event.target.value)}
        />
      </CatalogueLanguageField>
      <fieldset className="space-y-3">
        <legend className="font-medium">{t('translation.components')}</legend>
        {components.map((component, index) => (
          // oxlint-disable-next-line react/no-array-index-key -- the rows have no identity and every field is controlled; by position, the focus stays on the same control when a row is removed
          <div key={index} className={fieldGroup}>
            <SelectField
              id={`mixture-crop-${index}`}
              label={t('catalogue.label.crop')}
              required
              value={component.plantTypeId}
              disabled={pending || readOnly || !!refresh}
              onChange={(event) => update(index, { plantTypeId: event.target.value, cultivarId: null })}
            >
              <option value="">{t('editor.chooseCrop')}</option>
              {catalogue.plants.map((crop) => (
                <option key={crop.id} value={crop.id}>
                  {display.name('plant_types', crop)}
                </option>
              ))}
            </SelectField>
            <SelectField
              id={`mixture-cultivar-${index}`}
              label={t('catalogue.cultivarOptional')}
              value={component.cultivarId ?? ''}
              disabled={pending || readOnly || !!refresh}
              onChange={(event) => update(index, { cultivarId: event.target.value || null })}
            >
              <option value="">{t('translation.anyCultivar')}</option>
              {catalogue.cultivars
                ?.filter((cultivar) => cultivar.plantTypeId === component.plantTypeId)
                .map((cultivar) => (
                  <option key={cultivar.id} value={cultivar.id}>
                    {display.name('plant_cultivars', cultivar)}
                  </option>
                ))}
            </SelectField>
            <NumberField
              id={`mixture-percentage-${index}`}
              label={t('translation.percentage')}
              unit="%"
              min={SMALLEST_POSITIVE_AMOUNT}
              max={FULL_PERCENT}
              step="any"
              required
              value={component.percentage || ''}
              disabled={pending || readOnly || !!refresh}
              onChange={(event) => update(index, { percentage: Number(event.target.value) })}
            />
            <Button
              variant="secondary"
              disabled={pending || readOnly || !!refresh || components.length === 1}
              onClick={() => setComponents(components.filter((_, i) => i !== index))}
            >
              {t('translation.removeComponent')}
            </Button>
          </div>
        ))}
        <p role="status" className="text-sm">
          {t('translation.totalPercentage', {
            value: Number(components.reduce((sum, item) => sum + item.percentage, 0).toFixed(6)),
          })}
        </p>
        <Button
          variant="secondary"
          disabled={pending || readOnly || !!refresh || components.length >= MAX_MIXTURE_COMPONENTS}
          onClick={() => setComponents([...components, { plantTypeId: '', cultivarId: null, percentage: 0 }])}
        >
          {t('translation.addComponent')}
        </Button>
      </fieldset>
      <ErrorText role="alert">{error}</ErrorText>
      <p role="status" className="text-sm empty:hidden">
        {message}
      </p>
      {refresh && (
        <Button
          variant="secondary"
          disabled={pending}
          onClick={async () => {
            setPending(true);
            try {
              await refresh();
              setRefresh(undefined);
              setError('');
              setMessage(t('translation.catalogueSaved'));
            } catch {
              setError(t('translation.savedRefreshFailed'));
            } finally {
              setPending(false);
            }
          }}
        >
          {t('translation.refreshSaved')}
        </Button>
      )}
      {!readOnly && (
        <Button type="submit" disabled={pending || !!refresh}>
          {t('translation.saveEntry')}
        </Button>
      )}
    </form>
  );
}
