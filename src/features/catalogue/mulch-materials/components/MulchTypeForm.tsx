import type { ReactNode } from 'react';

import { mulchEstimateModes } from '@/domain/catalogue/mulchCatalogue';
import type { MulchCatalogue, MulchType } from '@/domain/catalogue/mulchCatalogue';
import { MAX_NOTES_LENGTH, MAX_NAME_LENGTH } from '@/domain/fieldLimits';
import { CatalogueBack } from '@/features/catalogue/components/CatalogueBack';
import { CatalogueLanguageField } from '@/features/catalogue/localization/components/CatalogueLanguageField';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import type { CatalogueLanguageTarget } from '@/features/catalogue/localization/types/catalogueLanguageTarget';
import { useMulchTypeForm } from '@/features/catalogue/mulch-materials/hooks/useMulchTypeForm';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';
import { Hint } from '@/shared/ui/Hint';
import { NumberField } from '@/shared/ui/NumberField';
import { SelectField } from '@/shared/ui/SelectField';
import { TextField } from '@/shared/ui/TextField';

type MulchTypeFormProps = {
  catalogue: MulchCatalogue;
  current?: MulchType;
  onSaved: (entry: MulchType, readAgain: boolean) => void;
  onCancel: () => void;
  readOnly?: boolean;
  navigation?: ReactNode;
};

export function MulchTypeForm({
  catalogue,
  current: given,
  onSaved,
  onCancel,
  readOnly = false,
  navigation,
}: MulchTypeFormProps) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const categories = catalogue.categories?.filter((category) => category.code !== 'living') ?? [];
  const material = useMulchTypeForm({
    current: given,
    defaultCategoryId: categories[0]?.id ?? '',
    readOnly,
    onSaved,
    onCancel,
  });
  // The material as saved last, which the catalogue may not show yet.
  const current = material.entry;
  const { fields, change, pending, formRef } = material;
  const { categoryId, name, notes, estimateMode, depthCm: depth } = fields;
  // A translatable field of this entry, which its language button opens.
  const languageTarget = (field: string, label: string, sourceValue: string): CatalogueLanguageTarget => ({
    entity: 'mulch_types',
    current,
    field,
    label,
    sourceValue,
    disabled: pending,
    readOnly,
  });
  return (
    <form ref={formRef} onSubmit={material.submit} className="space-y-4">
      <CatalogueBack onBack={onCancel} disabled={pending} />
      <h3 tabIndex={-1} className="font-semibold focus:outline-none">
        {current ? display.material(current, { captured: false }) : t(newTitleKey(readOnly))}
      </h3>
      {navigation && <fieldset disabled={pending}>{navigation}</fieldset>}
      {!readOnly && <Hint size="sm">{t('translation.editHint')}</Hint>}
      <CatalogueLanguageField target={languageTarget('name', t('catalogue.label.name'), name)}>
        <TextField
          id="mulch-type-name"
          label={t('catalogue.label.name')}
          required
          maxLength={MAX_NAME_LENGTH}
          value={readOnly && current ? display.material(current, { captured: false }) : name}
          disabled={pending || readOnly}
          onChange={(event) => change({ name: event.target.value })}
        />
      </CatalogueLanguageField>
      <SelectField
        id="mulch-category"
        label={t('catalogue.category')}
        value={categoryId}
        required
        disabled={pending || readOnly}
        onChange={(e) => change({ categoryId: e.target.value })}
      >
        {categories.map((item) => (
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
        values={mulchEstimateModes}
        onChoose={(estimateMode) => change({ estimateMode })}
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
          onChange={(event) => change({ depthCm: event.target.value })}
        />
      )}
      <CatalogueLanguageField target={languageTarget('notes', t('translation.notesOptional'), notes)}>
        <TextField
          id="mulch-type-notes"
          label={t('translation.notesOptional')}
          maxLength={MAX_NOTES_LENGTH}
          value={readOnly && current ? display.field('mulch_types', { id: current.id }, 'notes', notes) : notes}
          disabled={pending || readOnly}
          onChange={(event) => change({ notes: event.target.value })}
        />
      </CatalogueLanguageField>
      <ErrorText role="alert">{material.error}</ErrorText>
      <p role="status" className="text-sm empty:hidden">
        {material.message}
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

// The heading of a form for a material not saved yet: viewing or adding.
function newTitleKey(readOnly: boolean): TranslationKey {
  return readOnly ? 'translation.material' : 'translation.addMaterial';
}
