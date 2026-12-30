import type { ReactNode } from 'react';

import { knownByLook, mulchEstimateModes, mulchLookLabels, mulchLooks } from '@/domain/catalogue/mulchCatalogue';
import type { MulchCatalogue, MulchType } from '@/domain/catalogue/mulchCatalogue';
import { CatalogueBack } from '@/features/catalogue/components/CatalogueBack';
import { EntryTextField } from '@/features/catalogue/localization/components/EntryTextField';
import { TextEditsContext } from '@/features/catalogue/localization/hooks/textEditsContext';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { useMulchTypeForm } from '@/features/catalogue/mulch-materials/hooks/useMulchTypeForm';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { CheckedForm } from '@/shared/ui/CheckedForm';
import { ErrorText } from '@/shared/ui/ErrorText';
import { Hint } from '@/shared/ui/Hint';
import { NumberField } from '@/shared/ui/NumberField';
import { SelectField } from '@/shared/ui/SelectField';
import { StatusText } from '@/shared/ui/StatusText';

type MulchTypeFormProps = {
  catalogue: MulchCatalogue;
  current?: MulchType;
  onSaved: (entry: MulchType, readAgain: boolean) => void;
  onCancel: () => void;
  navigation?: ReactNode;
};

export function MulchTypeForm({ catalogue, current: given, onSaved, onCancel, navigation }: MulchTypeFormProps) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const categories = catalogue.categories?.filter((category) => category.code !== 'living') ?? [];
  const material = useMulchTypeForm({
    current: given,
    defaultCategoryId: categories[0]?.id ?? '',
    onSaved,
    onCancel,
  });
  // The material as saved last, which the catalogue may not show yet.
  const current = material.entry;
  const { fields, change, pending, formRef } = material;
  const { categoryId, name, notes, look, estimateMode, depthCm: depth } = fields;
  return (
    <TextEditsContext value={material.textEdits}>
      <CheckedForm ref={formRef} check={material.check} onSubmit={material.submit} className="space-y-4">
        <CatalogueBack onBack={onCancel} disabled={pending} />
        <h3 tabIndex={-1} className="font-semibold focus:outline-none">
          {current ? display.material(current, { captured: false }) : t('catalogue.addMulchType')}
        </h3>
        {navigation && <fieldset disabled={pending}>{navigation}</fieldset>}
        <Hint size="sm">{t('translation.editHint')}</Hint>
        <EntryTextField
          id="mulch-type-name"
          name="name"
          entity="mulch_types"
          entry={current}
          value={name}
          disabled={pending}
          onChange={(value) => change({ name: value })}
        />
        <SelectField
          id="mulch-category"
          label={t('catalogue.category')}
          value={categoryId}
          required
          disabled={pending}
          onChange={(e) => change({ categoryId: e.target.value })}
        >
          {categories.map((item) => (
            <option key={item.id} value={item.id}>
              {display.name('mulch_categories', item)}
            </option>
          ))}
        </SelectField>
        {(!current || knownByLook(current)) && (
          <SelectField
            id="mulch-look"
            label={t('mulch.look')}
            hint={t('mulch.lookHint')}
            value={look}
            disabled={pending}
            values={mulchLooks}
            onChoose={(look) => change({ look })}
          >
            {mulchLooks.map((value) => (
              <option key={value} value={value}>
                {t(mulchLookLabels[value])}
              </option>
            ))}
          </SelectField>
        )}
        <SelectField
          id="mulch-estimate-mode"
          label={t('mulch.estimateType')}
          value={estimateMode}
          disabled={pending}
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
            disabled={pending}
            onChange={(event) => change({ depthCm: event.target.value })}
          />
        )}
        <EntryTextField
          id="mulch-type-notes"
          name="notes"
          entity="mulch_types"
          entry={current}
          value={notes}
          disabled={pending}
          onChange={(value) => change({ notes: value })}
        />
        <ErrorText role="alert">{material.error}</ErrorText>
        <StatusText>{material.message}</StatusText>
        <div data-phone-form-actions>
          <Button type="submit" busy={pending} busyLabel={t('common.saving')}>
            {t('catalogue.saveMulchType')}
          </Button>
        </div>
      </CheckedForm>
    </TextEditsContext>
  );
}
