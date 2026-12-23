import type { ReactNode } from 'react';

import type { CatalogueText } from '@/domain/catalogue/catalogueTranslation';
import type { ProductCatalogue } from '@/domain/catalogue/productCatalogue';
import { MAX_NOTES_LENGTH, MAX_NAME_LENGTH } from '@/domain/fieldLimits';
import { CatalogueBack } from '@/features/catalogue/components/CatalogueBack';
import { CatalogueLanguageField } from '@/features/catalogue/localization/components/CatalogueLanguageField';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import type { CatalogueLanguageTarget } from '@/features/catalogue/localization/types/catalogueLanguageTarget';
import { useProductEntryForm } from '@/features/catalogue/products/hooks/useProductEntryForm';
import { type ProductSection, type ProductEntry, isProduct } from '@/features/catalogue/products/utils/productEntry';
import type { Translator } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { PhotoField } from '@/shared/photos/PhotoField';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';
import { Hint } from '@/shared/ui/Hint';
import { SelectField } from '@/shared/ui/SelectField';
import { TextAreaField } from '@/shared/ui/TextAreaField';
import { TextField } from '@/shared/ui/TextField';

import { RateInput } from './RateInput';

export function ProductCatalogueForm({
  section,
  current: given,
  catalogue,
  onBack,
  onSaved,
  readOnly,
  navigation,
}: {
  section: ProductSection;
  current?: ProductEntry;
  catalogue: ProductCatalogue;
  onBack: () => void;
  onSaved: (entry: ProductEntry, readAgain: boolean) => void;
  readOnly: boolean;
  navigation?: ReactNode;
}) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const form = useProductEntryForm({ section, current: given, readOnly, onBack, onSaved });
  // The entry as saved last, which the catalogue may not show yet.
  const current = form.entry;
  const { fields, change, photo, pending, formRef } = form;
  const { name, category, notes, amount, unit } = fields;
  const existingProduct = current && isProduct(current) ? current : undefined;
  const title = entryTitle({ current, section, display, t });
  const nameLabel = t('catalogue.label.name');
  const notesLabel = t('catalogue.notesOptional');
  // A translatable field of this entry, which its language button opens.
  const languageTarget = (field: string, label: string, sourceValue: string): CatalogueLanguageTarget => ({
    entity: section,
    current,
    field,
    label,
    sourceValue,
    disabled: pending,
    readOnly,
  });
  return (
    <form ref={formRef} onSubmit={form.submit} className="space-y-4">
      <CatalogueBack onBack={onBack} disabled={pending} />
      <h3 tabIndex={-1} className="font-semibold focus:outline-none">
        {title}
      </h3>
      {navigation && <fieldset disabled={pending}>{navigation}</fieldset>}
      {!readOnly && <Hint size="sm">{t('translation.editHint')}</Hint>}
      <fieldset disabled={pending} className="space-y-3">
        <CatalogueLanguageField target={languageTarget('name', nameLabel, name)}>
          <TextField
            id="ground-name"
            label={nameLabel}
            required
            maxLength={MAX_NAME_LENGTH}
            disabled={readOnly}
            value={readOnly ? title : name}
            onChange={(event) => change({ name: event.target.value })}
          />
        </CatalogueLanguageField>
        {section === 'products' && (
          <>
            <SelectField
              id="ground-category"
              label={t('catalogue.category')}
              required
              value={category}
              disabled={readOnly}
              onChange={(event) => change({ category: event.target.value })}
            >
              <option value="">{t('product.none')}</option>
              {catalogue.categories.map((item) => (
                <option key={item.id} value={item.id}>
                  {display.productCategory(item)}
                </option>
              ))}
            </SelectField>
            <CatalogueLanguageField target={languageTarget('notes', notesLabel, notes)}>
              <TextAreaField
                id="ground-product-notes"
                label={notesLabel}
                maxLength={MAX_NOTES_LENGTH}
                disabled={readOnly}
                value={
                  readOnly && existingProduct
                    ? display.field(
                        'products',
                        { id: existingProduct.id, version: existingProduct.version },
                        'notes',
                        notes,
                      )
                    : notes
                }
                onChange={(event) => change({ notes: event.target.value })}
              />
            </CatalogueLanguageField>
            <PhotoField
              path={existingProduct?.photo_path}
              value={photo.value}
              onChange={form.changePhoto}
              onBlocked={photo.setBlocked}
              name={existingProduct ? title : name}
              disabled={pending}
              readOnly={readOnly}
            />
          </>
        )}
        <RateInput
          amount={amount}
          unit={unit}
          onAmount={(value) => change({ amount: value })}
          onUnit={(value) => change({ unit: value })}
          readOnly={readOnly}
          label={t(section === 'products' ? 'product.rate' : 'product.categoryRate')}
        />
      </fieldset>
      {existingProduct?.archived && <p className="text-sm">{t('product.archived')}</p>}
      <ErrorText role="alert">{form.error}</ErrorText>
      <p role="status" className="text-sm empty:hidden">
        {form.message}
      </p>
      {!readOnly && (
        <div data-phone-form-actions className="flex flex-wrap gap-2">
          <Button type="submit" disabled={pending || photo.blocked}>
            {t(pending ? 'catalogue.savingEntry' : 'catalogue.save')}
          </Button>
          {existingProduct && (
            <Button type="button" variant="secondary" disabled={pending || form.dirty} onClick={form.archive}>
              {t(existingProduct.archived ? 'product.restore' : 'product.archive')}
            </Button>
          )}
        </div>
      )}
    </form>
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
