import { useEffect, useRef, useState } from 'react';

import type { ProductCategory } from '@/domain/catalogue/productCatalogue';
import { removeCatalogueEntry } from '@/features/catalogue/api/catalogueRemovalRepository';
import { CatalogueDescription } from '@/features/catalogue/components/CatalogueDescription';
import { CatalogueEntryRow } from '@/features/catalogue/components/CatalogueEntryRow';
import { CatalogueRemovalDialog } from '@/features/catalogue/components/CatalogueRemovalDialog';
import { CatalogueSiblingNavigation } from '@/features/catalogue/components/CatalogueSiblingNavigation';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import { useGroundCatalogue } from '@/features/catalogue/products/api/groundRepository';
import { type GroundSection, type GroundEntry, isProduct } from '@/features/catalogue/products/utils/groundEntry';
import { useDetailScroll } from '@/shared/hooks/useDetailScroll';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useWorkspaceNavigation } from '@/shared/navigation/workspaceNavigationContext';
import { Button } from '@/shared/ui/Button';
import { SuccessText } from '@/shared/ui/SuccessText';
import { TextField } from '@/shared/ui/TextField';

import { GroundCatalogueForm } from './GroundCatalogueForm';

export function GroundCataloguePanel({ userId, section }: { userId: string; section: GroundSection }) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const navigation = useWorkspaceNavigation();
  const result = useGroundCatalogue(userId);
  const [query, setQuery] = useState('');
  const [removing, setRemoving] = useState<ProductCategory>();
  const [message, setMessage] = useState('');
  const [detail, setDetail] = useState<{ current?: GroundEntry; sequence: readonly string[]; key: string }>();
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
  const name = (entry: GroundEntry) =>
    isProduct(entry) ? display.name('products', entry) : display.productCategory(entry);
  if (detail) {
    const { current, sequence } = detail;
    const index = current ? sequence.indexOf(current.id) : -1;
    const previous = index > 0 ? entries.find((item) => item.id === sequence[index - 1]) : undefined;
    const next = index >= 0 ? entries.find((item) => item.id === sequence[index + 1]) : undefined;
    function open(item: GroundEntry) {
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
        isProduct(entry)
          ? display.field('products', { id: entry.id, version: entry.version }, 'notes', entry.notes)
          : undefined,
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
