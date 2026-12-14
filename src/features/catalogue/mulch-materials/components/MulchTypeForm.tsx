import { useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';

import type { MulchCatalogue, MulchDetails, MulchEstimateMode, MulchType } from '@/domain/catalogue/mulchCatalogue';
import { validateMulchDetails, validMulchMeasurement } from '@/domain/catalogue/mulchCatalogue';
import { MAX_NOTES_LENGTH, MAX_NAME_LENGTH } from '@/domain/fieldLimits';
import { mulchEstimateSettings } from '@/domain/layout/mulchEstimate';
import { CatalogueBack } from '@/features/catalogue/components/CatalogueBack';
import { CatalogueLanguageField } from '@/features/catalogue/localization/components/CatalogueLanguageField';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import { mulchCatalogueError } from '@/features/catalogue/mulch-materials/api/mulchCatalogueErrors';
import { storageErrorText } from '@/shared/errors/gardenErrors';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useFormLeave } from '@/shared/navigation/workspaceNavigationContext';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';
import { Hint } from '@/shared/ui/Hint';
import { NumberField } from '@/shared/ui/NumberField';
import { SelectField } from '@/shared/ui/SelectField';
import { TextField } from '@/shared/ui/TextField';

type MulchTypeFormProps = {
  catalogue: MulchCatalogue;
  current?: MulchType;
  onSave: (details: MulchDetails) => Promise<void>;
  onCancel: () => void;
  readOnly?: boolean;
  navigation?: ReactNode;
};

export function MulchTypeForm({
  catalogue,
  current,
  onSave,
  onCancel,
  readOnly = false,
  navigation,
}: MulchTypeFormProps) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const [categoryId, setCategoryId] = useState(current?.categoryId ?? '');
  const [name, setName] = useState(current?.name ?? '');
  const [notes, setNotes] = useState(current?.notes ?? '');
  const settings = current && mulchEstimateSettings(current);
  const [estimateMode, setEstimateMode] = useState<MulchEstimateMode>(settings?.estimateMode ?? 'bulk');
  const [depth, setDepth] = useState(settings?.defaultDepthCm?.toString() ?? '');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const busy = useRef(false);
  const fields = JSON.stringify([name, notes, categoryId, estimateMode, estimateMode === 'bulk' ? depth : '']);
  const [originalFields, setOriginalFields] = useState(fields);
  const formRef = useFormLeave({ dirty: !readOnly && fields !== originalFields, pending, submit, discard: onCancel });
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current || readOnly) return;
    const defaultDepthCm = estimateMode === 'bulk' && depth !== '' ? Number(depth) : undefined;
    const details = {
      name,
      notes,
      categoryId: categoryId || null,
      plantTypeId: null,
      cultivarId: null,
      estimateMode,
      defaultDepthCm,
    };
    const problem =
      defaultDepthCm !== undefined && !validMulchMeasurement(defaultDepthCm)
        ? t('mulch.invalidDepth')
        : validateMulchDetails(details, t);
    if (problem) {
      setError(problem);
      return;
    }
    busy.current = true;
    setPending(true);
    setError('');
    try {
      await onSave(details);
      setOriginalFields(fields);
      setMessage(t('translation.catalogueSaved'));
      return true;
    } catch (problem) {
      setError(storageErrorText(mulchCatalogueError(problem), t));
    } finally {
      busy.current = false;
      setPending(false);
    }
  }
  return (
    <form ref={formRef} onSubmit={submit} className="space-y-4">
      <CatalogueBack onBack={onCancel} disabled={pending} />
      <h3 tabIndex={-1} className="font-semibold focus:outline-none">
        {current
          ? display.material(current, { captured: false })
          : readOnly
            ? t('translation.material')
            : t('translation.addMaterial')}
      </h3>
      {navigation && <fieldset disabled={pending}>{navigation}</fieldset>}
      {!readOnly && <Hint size="sm">{t('translation.editHint')}</Hint>}
      <CatalogueLanguageField
        entity={'mulch_types'}
        current={current}
        field="name"
        label={t('catalogue.label.name')}
        sourceValue={name}
        disabled={pending}
        readOnly={readOnly}
      >
        <TextField
          id="mulch-type-name"
          label={t('catalogue.label.name')}
          required
          maxLength={MAX_NAME_LENGTH}
          value={readOnly && current ? display.material(current, { captured: false }) : name}
          disabled={pending || readOnly}
          onChange={(event) => setName(event.target.value)}
        />
      </CatalogueLanguageField>
      <SelectField
        id="mulch-category"
        label={t('catalogue.category')}
        value={categoryId}
        required={!current || !!current.categoryId}
        disabled={pending || readOnly}
        onChange={(e) => setCategoryId(e.target.value)}
      >
        <option value="">{t('catalogue.unclassified')}</option>
        {catalogue.categories
          ?.filter((category) => category.code !== 'living')
          .map((item) => (
            <option key={item.id} value={item.id}>
              {display.name('mulch_categories', item)}
            </option>
          ))}
      </SelectField>
      <SelectField
        id="mulch-estimate-mode"
        label={t('mulch.estimateType')}
        value={estimateMode}
        disabled={pending || readOnly}
        onChange={(event) => setEstimateMode(event.target.value as MulchEstimateMode)}
      >
        <option value="bulk">{t('mulch.bulk')}</option>
        <option value="sheet">{t('mulch.sheet')}</option>
      </SelectField>
      {estimateMode === 'bulk' && (
        <NumberField
          id="mulch-default-depth"
          label={t('mulch.defaultDepth')}
          step="any"
          value={depth}
          disabled={pending || readOnly}
          onChange={(event) => setDepth(event.target.value)}
        />
      )}
      <CatalogueLanguageField
        entity={'mulch_types'}
        current={current}
        field="notes"
        label={t('translation.notesOptional')}
        sourceValue={notes}
        disabled={pending}
        readOnly={readOnly}
      >
        <TextField
          id="mulch-type-notes"
          label={t('translation.notesOptional')}
          maxLength={MAX_NOTES_LENGTH}
          value={readOnly && current ? display.field('mulch_types', { id: current.id }, 'notes', notes) : notes}
          disabled={pending || readOnly}
          onChange={(event) => setNotes(event.target.value)}
        />
      </CatalogueLanguageField>
      <ErrorText role="alert">{error}</ErrorText>
      <p role="status" className="text-sm empty:hidden">
        {message}
      </p>
      {!readOnly && (
        <div data-phone-form-actions>
          <Button type="submit" disabled={pending || readOnly}>
            {pending ? t('translation.savingEntry') : t('translation.saveMaterial')}
          </Button>
        </div>
      )}
    </form>
  );
}
