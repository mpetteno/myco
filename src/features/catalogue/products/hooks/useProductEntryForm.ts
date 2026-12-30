/*
 * The form of a product or a product category while it is open, on the catalogue's form hook:
 * the fields as edited, the product photo, and the save. Archiving a product saves only that
 * flag, and the form's next save starts from the version it made. See docs/catalogues.md,
 * "Products and preparation".
 */

import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import type { FormEvent, RefObject } from 'react';

import { validAmount } from '@/domain/catalogue/productCatalogue';
import type { Product, ProductDetails, ProductUnit } from '@/domain/catalogue/productCatalogue';
import { readCatalogueAgain } from '@/features/catalogue/api/queries';
import { useCatalogueForm } from '@/features/catalogue/hooks/useCatalogueForm';
import type { TextEdits } from '@/features/catalogue/localization/utils/textEdits';
import { stageCataloguePhoto } from '@/features/catalogue/photos/api/cataloguePhotoRepository';
import { productSaveTexts } from '@/features/catalogue/products/api/productErrors';
import { archiveProduct, saveProduct, saveProductCategory } from '@/features/catalogue/products/api/productRepository';
import { isProduct } from '@/features/catalogue/products/utils/productEntry';
import type { ProductEntry, ProductSection } from '@/features/catalogue/products/utils/productEntry';
import { savedKey, saveWords } from '@/features/catalogue/utils/saveWords';
import type { SaveWords } from '@/features/catalogue/utils/saveWords';
import { dataError } from '@/shared/errors/dataError';
import { useSave } from '@/shared/hooks/useSave';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { usePhotoDraft } from '@/shared/photos/usePhotoDraft';
import type { PhotoDraft } from '@/shared/photos/usePhotoDraft';
import type { FieldCheck } from '@/shared/ui/useFieldCheck';

export type ProductFields = {
  readonly name: string;
  /** The id of the product's category. */
  readonly category: string;
  readonly notes: string;
  /** The rate per square metre, as typed. */
  readonly amount: string;
  readonly unit: ProductUnit;
};

export type ProductEntryFormOptions = {
  readonly section: ProductSection;
  readonly current: ProductEntry | undefined;
  readonly onBack: () => void;
  /** Called with the entry as saved, and whether the catalogue was read again after it. */
  readonly onSaved: (entry: ProductEntry, readAgain: boolean) => void;
};

export type ProductEntryForm = {
  readonly fields: ProductFields;
  /** The entry as saved last, or the newest version of it the form knows; none before a new entry's first save. */
  readonly entry: ProductEntry | undefined;
  readonly change: (values: Partial<ProductFields>) => void;
  readonly photo: PhotoDraft;
  /** Changes the photo and clears the last message. */
  readonly changePhoto: (value?: File | null) => void;
  readonly pending: boolean;
  readonly error: string;
  readonly message: string;
  readonly dirty: boolean;
  /** What is typed over the translations of the entry's fields. */
  readonly textEdits: TextEdits;
  readonly formRef: RefObject<HTMLFormElement | null>;
  /** What the fields say is wrong with them, for the `CheckedForm`. */
  readonly check: FieldCheck;
  readonly submit: (event?: FormEvent<HTMLFormElement>) => Promise<boolean>;
  /** Archives the product, or restores it. */
  readonly archive: () => void;
};

// What the form saves of a product or a category; a category has no category nor notes.
type ProductFormDetails = Omit<ProductDetails, 'photoPath'>;

/** The edited product or category and its save. */
export function useProductEntryForm({ section, current, onBack, onSaved }: ProductEntryFormOptions): ProductEntryForm {
  const { t } = useI18n();
  const client = useQueryClient();
  const photo = usePhotoDraft();
  // A photo that cannot be staged is worded as a failed save of the product.
  const stage = (id: string, file: File) => stageCataloguePhoto(id, file, productSaveTexts);
  const form = useCatalogueForm({
    name: section === 'products' ? 'product' : 'product category',
    current,
    initial: initialFields,
    compared: comparedFields,
    details: productFormDetails,
    check: (details) => (valid(details, section) ? null : dataError('product.invalid', { kind: 'invalid' })),
    save: async (details: ProductFormDetails, saved: ProductEntry | undefined, created) => {
      if (section === 'product_categories') return saveProductCategory(details, saved, created);
      return saveProduct({ ...details, photoPath: await photo.resolve(stage) }, saved, created);
    },
    saved: (entry, fields) => ({ ...fields, name: entry.name, ...(isProduct(entry) && { notes: entry.notes }) }),
    unsaved: photo.dirty,
    textEntity: section,
    blocked: photo.blocked,
    onDiscard: onBack,
    onSaved: (entry, readAgain) => {
      photo.change();
      onSaved(entry, readAgain);
    },
  });
  // The archive is a save of its own, kept with what it did until the form changes.
  const archiving = useSave({
    name: 'product archive',
    save: async ({ product, archived }: { product: Product; archived: boolean }) => {
      const written = await archiveProduct(product, archived);
      return { written, readAgain: await readCatalogueAgain(client) };
    },
  });
  // What the last press of Archive did, and nothing since the form changed or was saved: its
  // words stand in for the form's, which tell of an earlier save.
  const [archived, setArchived] = useState<{ readonly said?: TranslationKey }>();
  const pending = form.pending || archiving.pending;
  function change(values: Partial<ProductFields>) {
    setArchived(undefined);
    archiving.clear();
    form.change(values);
  }
  function changePhoto(value?: File | null) {
    change({});
    photo.change(value);
  }
  function archive() {
    const product = form.entry && isProduct(form.entry) ? form.entry : undefined;
    if (!product || pending) return;
    form.clear();
    setArchived({});
    void archiving.run({ product, archived: !product.archived }).then((outcome) => {
      if (outcome.status !== 'saved') return;
      const { written, readAgain } = outcome.result;
      setArchived({ said: savedKey(readAgain) });
      form.wrote(written, readAgain);
      onSaved(written, readAgain);
    });
  }
  function submit(event?: FormEvent<HTMLFormElement>): Promise<boolean> {
    setArchived(undefined);
    archiving.clear();
    return form.submit(event);
  }
  const words: SaveWords = archived ? saveWords(archiving.failure, archived.said, t) : form;
  return {
    fields: form.fields,
    entry: form.entry,
    change,
    textEdits: form.textEdits,
    photo,
    changePhoto,
    pending,
    error: words.error,
    message: words.message,
    dirty: form.dirty,
    formRef: form.formRef,
    check: form.check,
    submit,
    archive,
  };
}

function initialFields(current: ProductEntry | undefined): ProductFields {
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
function comparedFields({ name, category, notes, amount, unit }: ProductFields): unknown {
  return [name, category, notes, amount, amount ? unit : null];
}

// What a save sends: the name and notes trimmed, and a rate only with an amount.
function productFormDetails({ name, category, notes, amount, unit }: ProductFields): ProductFormDetails {
  return {
    name: name.trim(),
    categoryId: category,
    notes: notes.trim(),
    rate: amount ? { amount: Number(amount), unit } : null,
  };
}

// A name, a category for a product, and a rate the catalogue accepts, if one is given.
function valid({ name, categoryId, rate }: ProductFormDetails, section: ProductSection): boolean {
  return !!name && (section !== 'products' || !!categoryId) && (rate === null || validAmount(rate.amount));
}
