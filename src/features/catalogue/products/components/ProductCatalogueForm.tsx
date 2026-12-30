import type { ReactNode } from 'react';

import type { CatalogueText } from '@/domain/catalogue/catalogueTranslation';
import type { ProductCatalogue } from '@/domain/catalogue/productCatalogue';
import { CatalogueBack } from '@/features/catalogue/components/CatalogueBack';
import { EntryTextField } from '@/features/catalogue/localization/components/EntryTextField';
import { TextEditsContext } from '@/features/catalogue/localization/hooks/textEditsContext';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { useProductEntryForm } from '@/features/catalogue/products/hooks/useProductEntryForm';
import { type ProductSection, type ProductEntry, isProduct } from '@/features/catalogue/products/utils/productEntry';
import type { Translator } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { PhotoField } from '@/shared/photos/PhotoField';
import { Button } from '@/shared/ui/Button';
import { CheckedForm } from '@/shared/ui/CheckedForm';
import { ErrorText } from '@/shared/ui/ErrorText';
import { Hint } from '@/shared/ui/Hint';
import { SelectField } from '@/shared/ui/SelectField';
import { StatusText } from '@/shared/ui/StatusText';

import { RateInput } from './RateInput';

export function ProductCatalogueForm({
  section,
  current: given,
  catalogue,
  onBack,
  onSaved,
  navigation,
}: {
  section: ProductSection;
  current?: ProductEntry;
  catalogue: ProductCatalogue;
  onBack: () => void;
  onSaved: (entry: ProductEntry, readAgain: boolean) => void;
  navigation?: ReactNode;
}) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const form = useProductEntryForm({ section, current: given, onBack, onSaved });
  // The entry as saved last, which the catalogue may not show yet.
  const current = form.entry;
  const { fields, change, photo, pending, formRef } = form;
  const { name, category, notes, amount, unit } = fields;
  const existingProduct = current && isProduct(current) ? current : undefined;
  const title = entryTitle({ current, section, display, t });
  return (
    <TextEditsContext value={form.textEdits}>
      <CheckedForm ref={formRef} check={form.check} onSubmit={form.submit} className="space-y-4">
        <CatalogueBack onBack={onBack} disabled={pending} />
        <h3 tabIndex={-1} className="font-semibold focus:outline-none">
          {title}
        </h3>
        {navigation && <fieldset disabled={pending}>{navigation}</fieldset>}
        <Hint size="sm">{t('translation.editHint')}</Hint>
        <fieldset disabled={pending} className="space-y-3">
          <EntryTextField
            id="ground-name"
            name="name"
            entity={section}
            entry={current}
            value={name}
            disabled={pending}
            onChange={(value) => change({ name: value })}
          />
          {section === 'products' && (
            <>
              <SelectField
                id="ground-category"
                label={t('catalogue.category')}
                required
                value={category}
                onChange={(event) => change({ category: event.target.value })}
              >
                <option value="">{t('product.none')}</option>
                {catalogue.categories.map((item) => (
                  <option key={item.id} value={item.id}>
                    {display.productCategory(item)}
                  </option>
                ))}
              </SelectField>
              <EntryTextField
                id="ground-product-notes"
                name="notes"
                entity={section}
                entry={current}
                value={notes}
                disabled={pending}
                onChange={(value) => change({ notes: value })}
              />
              <PhotoField
                path={existingProduct?.photo_path}
                value={photo.value}
                onChange={form.changePhoto}
                onBlocked={photo.reportBlocked}
                name={existingProduct ? title : name}
                disabled={pending}
              />
            </>
          )}
          <RateInput
            amount={amount}
            unit={unit}
            onAmount={(value) => change({ amount: value })}
            onUnit={(value) => change({ unit: value })}
            label={t(section === 'products' ? 'product.rate' : 'product.categoryRate')}
          />
        </fieldset>
        {existingProduct?.archived && <p className="text-sm">{t('product.archived')}</p>}
        <ErrorText role="alert">{form.error}</ErrorText>
        <StatusText>{form.message}</StatusText>
        <div data-phone-form-actions className="flex flex-wrap gap-2">
          <Button type="submit" disabled={photo.blocked} busy={pending} busyLabel={t('common.saving')}>
            {t('catalogue.save')}
          </Button>
          {existingProduct && (
            <Button type="button" variant="secondary" disabled={pending || form.dirty} onClick={form.archive}>
              {t(existingProduct.archived ? 'product.restore' : 'product.archive')}
            </Button>
          )}
        </div>
      </CheckedForm>
    </TextEditsContext>
  );
}

// A saved entry is named in the reader's language; a new one says what is being added.
function entryTitle({
  current,
  section,
  display,
  t,
}: {
  current: ProductEntry | undefined;
  section: ProductSection;
  display: CatalogueText;
  t: Translator;
}): string {
  if (!current) return t(section === 'products' ? 'product.addProduct' : 'product.addCategory');
  return isProduct(current) ? display.name('products', current) : display.productCategory(current);
}
