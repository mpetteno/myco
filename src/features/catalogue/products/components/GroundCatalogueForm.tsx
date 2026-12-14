import { useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';

import { validAmount } from '@/domain/catalogue/productCatalogue';
import type { GroundCatalogue, ProductUnit } from '@/domain/catalogue/productCatalogue';
import { MAX_NOTES_LENGTH, MAX_NAME_LENGTH } from '@/domain/fieldLimits';
import { CatalogueBack } from '@/features/catalogue/components/CatalogueBack';
import { CatalogueLanguageField } from '@/features/catalogue/localization/components/CatalogueLanguageField';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import { stageCataloguePhoto } from '@/features/catalogue/photos/api/cataloguePhotoRepository';
import { groundSaveError } from '@/features/catalogue/products/api/groundErrors';
import { saveGroundCatalogue } from '@/features/catalogue/products/api/groundRepository';
import { type GroundSection, type GroundEntry, isProduct } from '@/features/catalogue/products/utils/groundEntry';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useFormLeave } from '@/shared/navigation/workspaceNavigationContext';
import { PhotoField } from '@/shared/photos/PhotoField';
import { downloadPhoto } from '@/shared/photos/photoRepository';
import { usePhotoDraft } from '@/shared/photos/usePhotoDraft';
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
  const { t } = useI18n();
  const display = useCatalogueText();
  const existingProduct = current && isProduct(current) ? current : undefined;
  const [name, setName] = useState(current?.name ?? '');
  const [category, setCategory] = useState(existingProduct?.category_id ?? '');
  const [notes, setNotes] = useState(existingProduct?.notes ?? '');
  const [amount, setAmount] = useState(String(current?.rate_amount ?? ''));
  const [unit, setUnit] = useState<ProductUnit>(current?.rate_unit ?? 'g');
  const fields = JSON.stringify([name, category, notes, amount, amount ? unit : null]);
  const [original, setOriginal] = useState(fields);
  const photo = usePhotoDraft();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const busy = useRef(false);
  const dirty = fields !== original || photo.dirty;
  const form = useFormLeave({ dirty: !readOnly && dirty, pending, submit, discard: onBack });
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    return save(false);
  }
  async function save(changeArchive: boolean) {
    if (busy.current || readOnly || photo.blocked) return false;
    const rate = amount ? Number(amount) : null;
    if (
      !changeArchive &&
      (!name.trim() || (section === 'products' && !category) || (rate !== null && !validAmount(rate)))
    ) {
      setError(t('ground.invalid'));
      return false;
    }
    busy.current = true;
    setPending(true);
    setError('');
    setMessage('');
    try {
      const values = { name: name.trim(), rate_amount: rate, rate_unit: rate === null ? null : unit };
      const photoPath = section === 'products' && !changeArchive ? await photo.resolve(stageCataloguePhoto) : undefined;
      const entry =
        changeArchive && existingProduct
          ? await saveGroundCatalogue('products', { archived: !existingProduct.archived }, existingProduct)
          : section === 'product_categories'
            ? await saveGroundCatalogue('product_categories', values, current)
            : await saveGroundCatalogue(
                'products',
                {
                  ...values,
                  category_id: category,
                  notes: notes.trim(),
                  ...(photoPath === undefined ? {} : { photo_path: photoPath }),
                },
                current,
              );
      if (!changeArchive) {
        photo.change();
        setName(entry.name);
        if (isProduct(entry)) setNotes(entry.notes);
        setOriginal(
          JSON.stringify([entry.name, category, isProduct(entry) ? entry.notes : notes, amount, amount ? unit : null]),
        );
      }
      onSaved(entry);
      setMessage(t('translation.catalogueSaved'));
      return true;
    } catch (problem) {
      setError(t(groundSaveError(problem)));
      return false;
    } finally {
      busy.current = false;
      setPending(false);
    }
  }
  const title = current
    ? isProduct(current)
      ? display.name('products', current)
      : display.productCategory(current)
    : t(section === 'products' ? 'ground.addProduct' : 'ground.addCategory');
  const nameLabel = t('catalogue.label.name');
  const notesLabel = t('translation.notesOptional');
  return (
    <form ref={form} onSubmit={submit} className="space-y-4">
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
            onChange={(event) => setName(event.target.value)}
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
              onChange={(event) => setCategory(event.target.value)}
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
                onChange={(event) => setNotes(event.target.value)}
              />
            </CatalogueLanguageField>
            <PhotoField
              path={existingProduct?.photo_path}
              value={photo.value}
              download={downloadPhoto}
              onChange={(value) => {
                setMessage('');
                photo.change(value);
              }}
              onBlocked={photo.setBlocked}
              disabled={pending}
              readOnly={readOnly}
            />
          </>
        )}
        <RateInput
          amount={amount}
          unit={unit}
          onAmount={setAmount}
          onUnit={setUnit}
          readOnly={readOnly}
          label={t(section === 'products' ? 'ground.rate' : 'phase.categoryRate')}
        />
      </fieldset>
      {existingProduct?.archived && <p className="text-sm">{t('ground.archived')}</p>}
      <ErrorText role="alert">{error}</ErrorText>
      <p role="status" className="text-sm empty:hidden">
        {message}
      </p>
      {!readOnly && (
        <div data-phone-form-actions className="flex flex-wrap gap-2">
          <Button type="submit" disabled={pending || photo.blocked}>
            {t(pending ? 'translation.savingEntry' : 'catalogue.save')}
          </Button>
          {existingProduct && (
            <Button type="button" variant="secondary" disabled={pending || dirty} onClick={() => void save(true)}>
              {t(existingProduct.archived ? 'ground.restore' : 'ground.archive')}
            </Button>
          )}
        </div>
      )}
    </form>
  );
}
