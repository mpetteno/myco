/*
 * The form of a product or a product category while it is open: the fields as edited, the
 * product photo, and the save. Archiving a product saves only that flag. See docs/catalogues.md,
 * "Products and preparation".
 */

import { useRef, useState } from 'react';
import type { FormEvent, RefObject } from 'react';

import { validAmount } from '@/domain/catalogue/productCatalogue';
import type { Product, ProductUnit } from '@/domain/catalogue/productCatalogue';
import { useCatalogueSaved } from '@/features/catalogue/hooks/useCatalogueSaved';
import { stageCataloguePhoto } from '@/features/catalogue/photos/api/cataloguePhotoRepository';
import { productSaveTexts } from '@/features/catalogue/products/api/groundErrors';
import { saveGroundCatalogue } from '@/features/catalogue/products/api/groundRepository';
import { isProduct } from '@/features/catalogue/products/utils/groundEntry';
import type { GroundEntry, GroundSection } from '@/features/catalogue/products/utils/groundEntry';
import { errorText } from '@/shared/errors/dataError';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useFormLeave } from '@/shared/navigation/workspaceNavigationContext';
import { usePhotoDraft } from '@/shared/photos/usePhotoDraft';
import type { PhotoDraft } from '@/shared/photos/usePhotoDraft';

// The columns a product and a category share.
type EntryValues = {
  readonly name: string;
  readonly rate_amount: number | null;
  readonly rate_unit: ProductUnit | null;
};

// One save: the archive flag of a product, a category, or a product with its own columns.
type EntryWrite = {
  readonly section: GroundSection;
  readonly current: GroundEntry | undefined;
  readonly existingProduct: Product | undefined;
  readonly changeArchive: boolean;
  readonly values: EntryValues;
  readonly product: {
    readonly category_id: string;
    readonly notes: string;
    readonly photoPath: string | null | undefined;
  };
};

export type GroundFields = {
  readonly name: string;
  /** The id of the product's category. */
  readonly category: string;
  readonly notes: string;
  /** The rate per square metre, as typed. */
  readonly amount: string;
  readonly unit: ProductUnit;
};

export type GroundEntryFormOptions = {
  readonly section: GroundSection;
  readonly current: GroundEntry | undefined;
  readonly readOnly: boolean;
  readonly onBack: () => void;
  readonly onSaved: (entry: GroundEntry) => void;
};

export type GroundEntryForm = {
  readonly fields: GroundFields;
  readonly change: (values: Partial<GroundFields>) => void;
  readonly photo: PhotoDraft;
  /** Changes the photo and clears the last message. */
  readonly changePhoto: (value: File | null) => void;
  readonly pending: boolean;
  readonly error: string;
  readonly message: string;
  readonly dirty: boolean;
  readonly form: RefObject<HTMLFormElement | null>;
  readonly submit: (event: FormEvent<HTMLFormElement>) => Promise<boolean>;
  /** Archives the product, or restores it. */
  readonly toggleArchive: () => void;
};

/** The edited product or category and its save. */
export function useGroundEntryForm({
  section,
  current,
  readOnly,
  onBack,
  onSaved,
}: GroundEntryFormOptions): GroundEntryForm {
  // The React Compiler cannot compile this: a `try` with `finally`.
  'use no memo';
  const { t } = useI18n();
  const catalogueSaved = useCatalogueSaved();
  const existingProduct = current && isProduct(current) ? current : undefined;
  const [fields, setFields] = useState(() => initialFields(current));
  const key = fieldsKey(fields);
  const [original, setOriginal] = useState(key);
  const photo = usePhotoDraft();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const busy = useRef(false);
  const dirty = key !== original || photo.dirty;
  const form = useFormLeave({ dirty: !readOnly && dirty, pending, submit, discard: onBack });
  function change(values: Partial<GroundFields>) {
    setFields((previous) => ({ ...previous, ...values }));
  }
  function changePhoto(value: File | null) {
    setMessage('');
    photo.change(value);
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    return save(false);
  }
  async function save(changeArchive: boolean) {
    if (busy.current || readOnly || photo.blocked) return false;
    const { name, category, notes, amount, unit } = fields;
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
      // A photo that cannot be staged is worded as a failed save of the product.
      const stage = (id: string, file: File) => stageCataloguePhoto(id, file, productSaveTexts);
      const photoPath = section === 'products' && !changeArchive ? await photo.resolve(stage) : undefined;
      const product = { category_id: category, notes: notes.trim(), photoPath };
      const entry = await writeEntry({ section, current, existingProduct, changeArchive, values, product });
      if (!changeArchive) {
        photo.change();
        const savedNotes = isProduct(entry) ? entry.notes : notes;
        setFields((previous) => ({
          ...previous,
          name: entry.name,
          ...(isProduct(entry) ? { notes: entry.notes } : {}),
        }));
        setOriginal(fieldsKey({ ...fields, name: entry.name, notes: savedNotes }));
      }
      onSaved(entry);
      await catalogueSaved();
      setMessage(t('translation.catalogueSaved'));
      return true;
    } catch (problem) {
      setError(errorText(problem, t));
      return false;
    } finally {
      busy.current = false;
      setPending(false);
    }
  }
  const toggleArchive = () => void save(true);
  return { fields, change, photo, changePhoto, pending, error, message, dirty, form, submit, toggleArchive };
}

function initialFields(current: GroundEntry | undefined): GroundFields {
  const existingProduct = current && isProduct(current) ? current : undefined;
  return {
    name: current?.name ?? '',
    category: existingProduct?.category_id ?? '',
    notes: existingProduct?.notes ?? '',
    amount: String(current?.rate_amount ?? ''),
    unit: current?.rate_unit ?? 'g',
  };
}

// What the form compares to tell whether it has unsaved changes; the unit counts only with an amount.
function fieldsKey({ name, category, notes, amount, unit }: GroundFields): string {
  return JSON.stringify([name, category, notes, amount, amount ? unit : null]);
}

async function writeEntry({
  section,
  current,
  existingProduct,
  changeArchive,
  values,
  product,
}: EntryWrite): Promise<GroundEntry> {
  if (changeArchive && existingProduct)
    return saveGroundCatalogue('products', { archived: !existingProduct.archived }, existingProduct);
  if (section === 'product_categories') return saveGroundCatalogue('product_categories', values, current);
  const { category_id, notes, photoPath } = product;
  return saveGroundCatalogue(
    'products',
    { ...values, category_id, notes, ...(photoPath === undefined ? {} : { photo_path: photoPath }) },
    current,
  );
}
