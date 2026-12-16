import type { ReactNode } from 'react';

import type { CatalogueText } from '@/domain/catalogue/catalogueTranslation';
import type { GroundCatalogue } from '@/domain/catalogue/productCatalogue';
import { MAX_NOTES_LENGTH, MAX_NAME_LENGTH } from '@/domain/fieldLimits';
import { CatalogueBack } from '@/features/catalogue/components/CatalogueBack';
import { CatalogueLanguageField } from '@/features/catalogue/localization/components/CatalogueLanguageField';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import { useGroundEntryForm } from '@/features/catalogue/products/hooks/useGroundEntryForm';
import { type GroundSection, type GroundEntry, isProduct } from '@/features/catalogue/products/utils/groundEntry';
import type { Translator } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { PhotoField } from '@/shared/photos/PhotoField';
import { downloadPhoto } from '@/shared/photos/photoRepository';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';
import { Hint } from '@/shared/ui/Hint';
import { SelectField } from '@/shared/ui/SelectField';
import { TextAreaField } from '@/shared/ui/TextAreaField';
import { TextField } from '@/shared/ui/TextField';

import { RateInput } from './RateInput';

export function GroundCatalogueForm({
  section,
  current,
  catalogue,
  onBack,
  onSaved,
  readOnly,
  navigation,
}: {
  section: GroundSection;
  current?: GroundEntry;
  catalogue: GroundCatalogue;
  onBack: () => void;
  onSaved: (entry: GroundEntry) => void;
  readOnly: boolean;
  navigation?: ReactNode;
}) {
  // The React Compiler cannot compile this: it reads, while rendering, an object that holds a ref.
  'use no memo';
  const { t } = useI18n();
  const display = useCatalogueText();
  const entry = useGroundEntryForm({ section, current, readOnly, onBack, onSaved });
  const { fields, change, photo, pending } = entry;
  const { name, category, notes, amount, unit } = fields;
  const existingProduct = current && isProduct(current) ? current : undefined;
  const title = entryTitle({ current, section, display, t });
  const nameLabel = t('catalogue.label.name');
  const notesLabel = t('translation.notesOptional');
  return (
    <form ref={entry.form} onSubmit={entry.submit} className="space-y-4">
      <CatalogueBack onBack={onBack} disabled={pending} />
      <h3 tabIndex={-1} className="font-semibold focus:outline-none">
        {title}
      </h3>
      {navigation && <fieldset disabled={pending}>{navigation}</fieldset>}
      {!readOnly && <Hint size="sm">{t('translation.editHint')}</Hint>}
      <fieldset disabled={pending} className="space-y-3">
        <CatalogueLanguageField
          entity={section}
          current={current}
          field="name"
          label={nameLabel}
          sourceValue={name}
          disabled={pending}
          readOnly={readOnly}
        >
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
              <option value="">{t('ground.none')}</option>
              {catalogue.categories.map((item) => (
                <option key={item.id} value={item.id}>
                  {display.productCategory(item)}
                </option>
              ))}
            </SelectField>
            <CatalogueLanguageField
              entity={section}
              current={current}
              field="notes"
              label={notesLabel}
              sourceValue={notes}
              disabled={pending}
              readOnly={readOnly}
            >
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
              download={downloadPhoto}
              onChange={entry.changePhoto}
              onBlocked={photo.setBlocked}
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
          label={t(section === 'products' ? 'ground.rate' : 'phase.categoryRate')}
        />
      </fieldset>
      {existingProduct?.archived && <p className="text-sm">{t('ground.archived')}</p>}
      <ErrorText role="alert">{entry.error}</ErrorText>
      <p role="status" className="text-sm empty:hidden">
        {entry.message}
      </p>
      {!readOnly && (
        <div data-phone-form-actions className="flex flex-wrap gap-2">
          <Button type="submit" disabled={pending || photo.blocked}>
            {t(pending ? 'translation.savingEntry' : 'catalogue.save')}
          </Button>
          {existingProduct && (
            <Button type="button" variant="secondary" disabled={pending || entry.dirty} onClick={entry.toggleArchive}>
              {t(existingProduct.archived ? 'ground.restore' : 'ground.archive')}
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
  current: GroundEntry | undefined;
  section: GroundSection;
  display: CatalogueText;
  t: Translator;
}): string {
  if (!current) return t(section === 'products' ? 'ground.addProduct' : 'ground.addCategory');
  return isProduct(current) ? display.name('products', current) : display.productCategory(current);
}
