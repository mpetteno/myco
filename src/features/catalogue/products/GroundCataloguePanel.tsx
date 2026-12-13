import { useEffect, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';

import { formatAmount, productUnits, validAmount } from '@/domain/catalogue/productCatalogue';
import type {
  GroundCatalogue,
  PreparationRate,
  Product,
  ProductCategory,
  ProductUnit,
} from '@/domain/catalogue/productCatalogue';
import { CatalogueBack } from '@/features/catalogue/CatalogueBack';
import { CatalogueDescription } from '@/features/catalogue/CatalogueDescription';
import { CatalogueEntryRow } from '@/features/catalogue/CatalogueEntryRow';
import { CatalogueRemovalDialog } from '@/features/catalogue/CatalogueRemovalDialog';
import { removeCatalogueEntry } from '@/features/catalogue/catalogueRemovalRepository';
import { CatalogueSiblingNavigation } from '@/features/catalogue/CatalogueSiblingNavigation';
import { CatalogueLanguageField } from '@/features/catalogue/localization/CatalogueLanguageField';
import { useCatalogueText } from '@/features/catalogue/localization/CatalogueTranslationsProvider';
import { stageCataloguePhoto } from '@/features/catalogue/photos/cataloguePhotoRepository';
import { useDetailScroll } from '@/shared/hooks/useDetailScroll';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useFormLeave, useWorkspaceNavigation } from '@/shared/navigation/WorkspaceNavigation';
import { PhotoField } from '@/shared/photos/PhotoField';
import { downloadPhoto } from '@/shared/photos/photoRepository';
import { photoError } from '@/shared/photos/photoStorage';
import { usePhotoDraft } from '@/shared/photos/usePhotoDraft';
import { Button } from '@/shared/ui/Button';
import { NumberField } from '@/shared/ui/NumberField';
import { SelectField } from '@/shared/ui/SelectField';
import { Sheet } from '@/shared/ui/Sheet';
import { TextAreaField } from '@/shared/ui/TextAreaField';
import { TextField } from '@/shared/ui/TextField';

import { removePreparationRate, saveGroundCatalogue, useGroundCatalogue } from './groundRepository';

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
  const [detail, setDetail] = useState<{ current?: Entry; sequence: string[]; key: string }>();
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
      <p role="status" className="text-sm text-green-800 empty:hidden dark:text-green-400">
        {message}
      </p>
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
  const form = useFormLeave(!readOnly && dirty, pending, submit, onBack);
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
      const code = (problem as { code?: string }).code;
      setError(t(photoError(problem) ?? (code === '23505' || code === '23514' ? 'ground.invalid' : 'ground.conflict')));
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
      {!readOnly && <p className="text-sm text-stone-600 dark:text-stone-400">{t('translation.editHint')}</p>}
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
            maxLength={100}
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
                maxLength={2000}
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
      <p role="alert" className="text-sm text-red-700 empty:hidden dark:text-red-400">
        {error}
      </p>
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

function RateInput({
  amount,
  unit,
  onAmount,
  onUnit,
  label,
  required,
  readOnly,
}: {
  amount: string;
  unit: ProductUnit;
  onAmount: (value: string) => void;
  onUnit: (value: ProductUnit) => void;
  label: string;
  required?: boolean;
  readOnly?: boolean;
}) {
  const { t } = useI18n();
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <NumberField
        id="ground-rate-amount"
        label={label}
        unit=""
        required={required}
        disabled={readOnly}
        min={Number.MIN_VALUE}
        max={Number.MAX_SAFE_INTEGER}
        step="any"
        value={amount}
        onChange={(e) => onAmount(e.target.value)}
      />
      <SelectField
        id="ground-rate-unit"
        label={t('ground.unit')}
        value={unit}
        disabled={readOnly}
        onChange={(e) => onUnit(e.target.value as ProductUnit)}
      >
        {productUnits.map((value) => (
          <option key={value}>{value}</option>
        ))}
      </SelectField>
    </div>
  );
}

export function PreparationRatesPanel({
  userId,
  cropId,
  cultivarId,
}: {
  userId: string;
  cropId: string;
  cultivarId?: string;
}) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const [open, setOpen] = useState(false);
  const catalogue = useGroundCatalogue(userId, open);
  const [editing, setEditing] = useState<PreparationRate | 'new'>();
  const data = catalogue.data;
  const rows =
    data?.rates.filter(
      (rate) => rate.plant_type_id === cropId && (!rate.cultivar_id || rate.cultivar_id === cultivarId),
    ) ?? [];
  const name = (rate: PreparationRate) => {
    const category = data?.categories.find((item) => item.id === rate.category_id);
    const product = data?.products.find((item) => item.id === rate.product_id);
    return category ? display.productCategory(category) : product && display.name('products', product);
  };
  return (
    <details className="space-y-3 pb-3" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className="min-h-11 cursor-pointer py-3 font-semibold">{t('phase.preparationRates')}</summary>
      {catalogue.error && (
        <p role="status">
          {t('ground.unavailable')}{' '}
          <Button type="button" variant="secondary" onClick={catalogue.retry}>
            {t('catalogue.refresh')}
          </Button>
        </p>
      )}
      {catalogue.loading && <p role="status">{t('catalogue.loadingReference')}</p>}
      {data && !rows.length && <p className="text-sm">{t('phase.noRates')}</p>}
      {data?.isAdmin && (
        <Button type="button" onClick={() => setEditing('new')}>
          {t('ground.addEntry')}
        </Button>
      )}
      <ul className="space-y-2">
        {rows.map((rate) => (
          <li key={rate.id} className="space-y-2 rounded-lg border border-stone-200 p-3 dark:border-stone-700">
            <p>
              {name(rate)} · {formatAmount(rate.rate_amount, rate.rate_unit, locale)}/m²
              {cultivarId && !rate.cultivar_id && ` · ${t('catalogue.inherited')}`}
            </p>
            {data?.isAdmin && (rate.cultivar_id ?? undefined) === cultivarId && (
              <Button type="button" variant="secondary" onClick={() => setEditing(rate)}>
                {t('catalogue.edit')}
              </Button>
            )}
          </li>
        ))}
      </ul>
      {data && editing && (
        <PreparationRateForm
          key={editing === 'new' ? 'new' : editing.id}
          data={data}
          cropId={cropId}
          cultivarId={cultivarId}
          current={editing === 'new' ? undefined : editing}
          onClose={() => setEditing(undefined)}
          onSaved={() => {
            setEditing(undefined);
            catalogue.retry();
          }}
        />
      )}
    </details>
  );
}

function PreparationRateForm({
  data,
  cropId,
  cultivarId,
  current,
  onClose,
  onSaved,
}: {
  data: GroundCatalogue;
  cropId: string;
  cultivarId?: string;
  current?: PreparationRate;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const [target, setTarget] = useState(
    current?.product_id
      ? `product:${current.product_id}`
      : current?.category_id
        ? `category:${current.category_id}`
        : '',
  );
  const [amount, setAmount] = useState(String(current?.rate_amount ?? ''));
  const [unit, setUnit] = useState<ProductUnit>(current?.rate_unit ?? 'g');
  const [dirty, setDirty] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const busy = useRef(false);
  const form = useFormLeave(dirty, pending, submit, onClose);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    return save(false);
  }
  async function save(remove: boolean) {
    if (busy.current) return false;
    if (!remove && (!target || !validAmount(Number(amount)))) {
      setError(t('ground.invalid'));
      return false;
    }
    busy.current = true;
    setPending(true);
    setError('');
    try {
      if (remove && current) await removePreparationRate(current);
      else {
        const [kind, id] = target.split(':');
        const values = {
          category_id: kind === 'category' ? id : null,
          product_id: kind === 'product' ? id : null,
          rate_amount: Number(amount),
          rate_unit: unit,
        };
        await saveGroundCatalogue(
          'preparation_rates',
          current ? values : { ...values, plant_type_id: cropId, cultivar_id: cultivarId ?? null },
          current,
        );
      }
      onSaved();
      return true;
    } catch (problem) {
      setError(t((problem as { code?: string }).code === '23505' ? 'phase.duplicateRate' : 'ground.conflict'));
      return false;
    } finally {
      busy.current = false;
      setPending(false);
    }
  }
  return (
    <Sheet phoneFull title={t('phase.preparationRates')} onClose={onClose} dismissible={!pending}>
      <form ref={form} onSubmit={submit} onChange={() => setDirty(true)} className="space-y-4">
        {error && (
          <p role="alert" className="text-sm text-red-700 dark:text-red-400">
            {error}
          </p>
        )}
        <fieldset disabled={pending} className="space-y-3">
          <SelectField
            id="phase-rate-target"
            label={t('phase.rateTarget')}
            value={target}
            required
            onChange={(e) => setTarget(e.target.value)}
          >
            <option value="">{t('ground.none')}</option>
            <optgroup label={t('ground.categories')}>
              {data.categories.map((item) => (
                <option key={item.id} value={`category:${item.id}`}>
                  {display.productCategory(item)}
                </option>
              ))}
            </optgroup>
            <optgroup label={t('ground.products')}>
              {data.products
                .filter((item) => !item.archived || item.id === current?.product_id)
                .map((item) => (
                  <option key={item.id} value={`product:${item.id}`}>
                    {display.name('products', item)}
                  </option>
                ))}
            </optgroup>
          </SelectField>
          <RateInput
            amount={amount}
            unit={unit}
            onAmount={setAmount}
            onUnit={setUnit}
            label={t('phase.ratePerArea')}
            required
          />
        </fieldset>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={pending}>
            {t('catalogue.save')}
          </Button>
          {current && (
            <Button type="button" variant="danger" disabled={pending} onClick={() => void save(true)}>
              {t('catalogue.remove')}
            </Button>
          )}
          <Button type="button" variant="secondary" disabled={pending} onClick={onClose}>
            {t('timeline.cancel')}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
