import { useEffect, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';

import { validAmount } from '@/domain/catalogue/productCatalogue';
import type { GroundCatalogue, Product, ProductCategory, ProductUnit } from '@/domain/catalogue/productCatalogue';
import { MAX_NOTES_LENGTH, MAX_NAME_LENGTH } from '@/domain/fieldLimits';
import { removeCatalogueEntry } from '@/features/catalogue/api/catalogueRemovalRepository';
import { CatalogueBack } from '@/features/catalogue/components/CatalogueBack';
import { CatalogueDescription } from '@/features/catalogue/components/CatalogueDescription';
import { CatalogueEntryRow } from '@/features/catalogue/components/CatalogueEntryRow';
import { CatalogueRemovalDialog } from '@/features/catalogue/components/CatalogueRemovalDialog';
import { CatalogueSiblingNavigation } from '@/features/catalogue/components/CatalogueSiblingNavigation';
import { CatalogueLanguageField } from '@/features/catalogue/localization/components/CatalogueLanguageField';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import { stageCataloguePhoto } from '@/features/catalogue/photos/api/cataloguePhotoRepository';
import { groundSaveError } from '@/features/catalogue/products/api/groundErrors';
import { saveGroundCatalogue, useGroundCatalogue } from '@/features/catalogue/products/api/groundRepository';
import { useDetailScroll } from '@/shared/hooks/useDetailScroll';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useFormLeave, useWorkspaceNavigation } from '@/shared/navigation/WorkspaceNavigation';
import { PhotoField } from '@/shared/photos/PhotoField';
import { downloadPhoto } from '@/shared/photos/photoRepository';
import { usePhotoDraft } from '@/shared/photos/usePhotoDraft';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';
import { Hint } from '@/shared/ui/Hint';
import { SelectField } from '@/shared/ui/SelectField';
import { SuccessText } from '@/shared/ui/SuccessText';
import { TextAreaField } from '@/shared/ui/TextAreaField';
import { TextField } from '@/shared/ui/TextField';

import { RateInput } from './RateInput';

type GroundSection = 'products' | 'product_categories';
type Entry = Product | ProductCategory;

function isProduct(entry: Entry): entry is Product {
  return 'category_id' in entry;
}

export function GroundCataloguePanel({ userId, section }: { userId: string; section: GroundSection }) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const navigation = useWorkspaceNavigation();
  const result = useGroundCatalogue(userId);
  const [query, setQuery] = useState('');
  const [removing, setRemoving] = useState<ProductCategory>();
  const [message, setMessage] = useState('');
  const [detail, setDetail] = useState<{ current?: Entry; sequence: readonly string[]; key: string }>();
  const container = useRef<HTMLDivElement>(null);
  const detailScroll = useDetailScroll(!detail && !!result.data);
  useEffect(() => {
    const element = container.current;
    const scroller = element?.closest('[data-page-scroll]');
    if (element && scroller)
      scroller.scrollTop += element.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
    element?.querySelector<HTMLElement>('h3')?.focus({ preventScroll: true });
  }, [detail?.key]);
  if (!result.data)
    return (
      <div className="space-y-2" role={result.error ? 'alert' : 'status'}>
        {t(result.error ? 'ground.unavailable' : 'catalogue.loadingReference')}
        {result.error && (
          <Button variant="secondary" onClick={result.retry}>
            {t('catalogue.refresh')}
          </Button>
        )}
      </div>
    );

  const { categories, products, isAdmin } = result.data;
  const entries = section === 'products' ? products : categories;
  const name = (entry: Entry) => (isProduct(entry) ? display.name('products', entry) : display.productCategory(entry));
  if (detail) {
    const { current, sequence } = detail;
    const index = current ? sequence.indexOf(current.id) : -1;
    const previous = index > 0 ? entries.find((item) => item.id === sequence[index - 1]) : undefined;
    const next = index >= 0 ? entries.find((item) => item.id === sequence[index + 1]) : undefined;
    function open(item: Entry) {
      const action = () => setDetail({ current: item, sequence, key: item.id });
      if (navigation) navigation.request(action);
      else action();
    }
    return (
      <div ref={container}>
        <GroundCatalogueForm
          key={detail.key}
          section={section}
          current={current}
          readOnly={!isAdmin}
          catalogue={result.data}
          onBack={() => {
            detailScroll.restore();
            setDetail(undefined);
          }}
          onSaved={(entry) => {
            setDetail({ ...detail, current: entry });
            result.retry();
          }}
          navigation={
            current && sequence.length ? (
              <CatalogueSiblingNavigation
                onPrevious={previous ? () => open(previous) : undefined}
                onNext={next ? () => open(next) : undefined}
              />
            ) : undefined
          }
        />
      </div>
    );
  }
  const normalized = query.trim().toLocaleLowerCase(locale);
  const filtered = entries
    .filter((entry) => {
      const category = isProduct(entry) ? categories.find((item) => item.id === entry.category_id) : undefined;
      return [
        entry.name,
        name(entry),
        category && display.productCategory(category),
        isProduct(entry) ? display.field('products', entry.id, 'notes', entry.notes, entry.version) : undefined,
      ].some((part) => part?.toLocaleLowerCase(locale).includes(normalized));
    })
    .sort((a, b) => name(a).localeCompare(name(b), locale));
  const groups =
    section === 'products'
      ? [
          ...categories.map((category) => ({
            id: category.id,
            label: display.productCategory(category),
            items: filtered.filter((entry) => isProduct(entry) && entry.category_id === category.id),
          })),
          {
            id: 'unclassified',
            label: t('catalogue.unclassified'),
            items: filtered.filter(
              (entry) => isProduct(entry) && !categories.some((category) => category.id === entry.category_id),
            ),
          },
        ]
      : [{ id: 'all', label: undefined, items: filtered }];
  return (
    <div className="space-y-4">
      {isAdmin && removing && (
        <CatalogueRemovalDialog
          key={removing.id}
          name={display.productCategory(removing)}
          onCancel={() => setRemoving(undefined)}
          onRemove={() => removeCatalogueEntry('product_category', removing)}
          onRemoved={() => {
            setRemoving(undefined);
            setMessage(t('catalogue.removed'));
            result.retry();
          }}
        />
      )}
      <CatalogueDescription isAdmin={isAdmin} />
      <TextField
        id={`search-${section}`}
        label={t(section === 'products' ? 'ground.searchProducts' : 'ground.searchCategories')}
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      {isAdmin && (
        <Button
          disabled={section === 'products' && !categories.length}
          onClick={() => {
            detailScroll.remember();
            setDetail({ sequence: [], key: 'new' });
          }}
        >
          {t(section === 'products' ? 'ground.addProduct' : 'ground.addCategory')}
        </Button>
      )}
      <SuccessText role="status">{message}</SuccessText>
      {!filtered.length && <p className="text-sm">{t('catalogue.noEntries')}</p>}
      {groups
        .filter((group) => group.items.length)
        .map((group) => (
          <section key={group.id} aria-label={group.label} className="space-y-3">
            {group.label && <h3 className="font-semibold">{group.label}</h3>}
            <ul className="space-y-3">
              {group.items.map((entry) => (
                <CatalogueEntryRow
                  key={entry.id}
                  title={isProduct(entry) && entry.archived ? `${name(entry)} · ${t('ground.archived')}` : name(entry)}
                  titleLevel={group.label ? 4 : 3}
                  actions={
                    <>
                      <Button
                        variant="secondary"
                        data-detail-entry={entry.id}
                        aria-label={t(isAdmin ? 'translation.editNamed' : 'translation.viewNamed', {
                          name: name(entry),
                        })}
                        onClick={() => {
                          detailScroll.remember();
                          setDetail({ current: entry, sequence: group.items.map((item) => item.id), key: entry.id });
                        }}
                      >
                        {t(isAdmin ? 'catalogue.edit' : 'translation.view')}
                      </Button>
                      {isAdmin && !isProduct(entry) && (
                        <Button
                          type="button"
                          variant="danger"
                          aria-label={t('catalogue.removeNamed', { name: name(entry) })}
                          onClick={() => {
                            setMessage('');
                            setRemoving(entry);
                          }}
                        >
                          {t('catalogue.remove')}
                        </Button>
                      )}
                    </>
                  }
                />
              ))}
            </ul>
          </section>
        ))}
      <Button variant="secondary" onClick={result.retry}>
        {t('catalogue.refresh')}
      </Button>
    </div>
  );
}

function GroundCatalogueForm({
  section,
  current,
  catalogue,
  onBack,
  onSaved,
  readOnly,
  navigation,
}: {
  section: GroundSection;
  current?: Entry;
  catalogue: GroundCatalogue;
  onBack: () => void;
  onSaved: (entry: Entry) => void;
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
                    ? display.field('products', existingProduct.id, 'notes', notes, existingProduct.version)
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
