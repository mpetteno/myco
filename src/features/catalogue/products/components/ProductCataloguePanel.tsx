import { useState } from 'react';

import type { ProductCategory } from '@/domain/catalogue/productCatalogue';
import { CatalogueDescription } from '@/features/catalogue/components/CatalogueDescription';
import { CatalogueEntryRow } from '@/features/catalogue/components/CatalogueEntryRow';
import { CatalogueLoadState } from '@/features/catalogue/components/CatalogueLoadState';
import { CatalogueRefresh } from '@/features/catalogue/components/CatalogueRefresh';
import { CatalogueRemovalDialog } from '@/features/catalogue/components/CatalogueRemovalDialog';
import { useDetailFocus } from '@/features/catalogue/hooks/useDetailFocus';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { useProductSection } from '@/features/catalogue/products/hooks/useProductCatalogue';
import { type ProductSection, type ProductEntry, isProduct } from '@/features/catalogue/products/utils/productEntry';
import {
  productEntryName,
  groundGroups,
  matchingProductEntries,
} from '@/features/catalogue/products/utils/productList';
import type { CatalogueDetail, CatalogueListView } from '@/features/catalogue/types/catalogueView';
import { useDetailScroll } from '@/shared/hooks/useDetailScroll';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { SuccessText } from '@/shared/ui/SuccessText';
import { TextField } from '@/shared/ui/TextField';

import { ProductEntryDetail } from './ProductEntryDetail';

/** The products or their categories: the list by category, or an entry's form. */
export function ProductCataloguePanel({ section }: { section: ProductSection }) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const [search, setSearch] = useState('');
  const [view, setView] = useState<CatalogueListView<CatalogueDetail<ProductEntry>>>({ kind: 'list' });
  const [removing, setRemoving] = useState<ProductCategory>();
  // What the last removal said, worded while the panel draws: a saved entry's editor says so itself.
  const [message, setMessage] = useState<TranslationKey | null>(null);
  // A Refresh takes away what the last save or removal said of the lists.
  const { data, isAdmin, error, reload, refresh } = useProductSection(() => setMessage(null));
  const detailScroll = useDetailScroll(view.kind === 'list' && !!data);
  const container = useDetailFocus(view.kind === 'editor' ? view.editor.key : undefined);
  if (!data) return <CatalogueLoadState loading="catalogue.loadingProducts" error={error} onRetry={reload} />;
  const name = (entry: ProductEntry) => productEntryName(entry, display);
  if (view.kind === 'editor' && (isAdmin || view.editor.current)) {
    const detail = view.editor;
    return (
      <div ref={container}>
        <ProductEntryDetail
          section={section}
          catalogue={data}
          detail={detail}
          readOnly={!isAdmin}
          onOpen={(next) => setView({ kind: 'editor', editor: next })}
          onBack={() => {
            detailScroll.restore();
            setView({ kind: 'list' });
          }}
          onSaved={(entry) => setView({ kind: 'editor', editor: { ...detail, current: entry } })}
        />
      </div>
    );
  }
  const list = { catalogue: data, section, display };
  const filtered = matchingProductEntries({ ...list, search, locale });
  const groups = groundGroups(list, filtered, t('catalogue.unclassified'));
  return (
    <div className="space-y-4">
      {isAdmin && removing && (
        <CatalogueRemovalDialog
          key={removing.id}
          name={display.productCategory(removing)}
          onCancel={() => setRemoving(undefined)}
          kind="product_category"
          entry={removing}
          onRemoved={(said) => {
            setRemoving(undefined);
            setMessage(said);
          }}
        />
      )}
      <CatalogueDescription isAdmin={isAdmin} />
      <TextField
        id={`search-${section}`}
        label={t(section === 'products' ? 'product.searchProducts' : 'product.searchCategories')}
        type="search"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
      {isAdmin && (
        <Button
          disabled={section === 'products' && !data.categories.length}
          onClick={() => {
            detailScroll.remember();
            setView({ kind: 'editor', editor: { sequence: [], key: 'new' } });
          }}
        >
          {t(section === 'products' ? 'product.addProduct' : 'product.addCategory')}
        </Button>
      )}
      <SuccessText role="status">{message && t(message)}</SuccessText>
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
                  title={isProduct(entry) && entry.archived ? `${name(entry)} · ${t('product.archived')}` : name(entry)}
                  titleLevel={group.label ? 4 : 3}
                  actions={
                    <>
                      <Button
                        variant="secondary"
                        data-detail-entry={entry.id}
                        aria-label={t(isAdmin ? 'catalogue.editNamed' : 'catalogue.viewNamed', {
                          name: name(entry),
                        })}
                        onClick={() => {
                          detailScroll.remember();
                          setView({
                            kind: 'editor',
                            editor: { current: entry, sequence: group.items.map((item) => item.id), key: entry.id },
                          });
                        }}
                      >
                        {t(isAdmin ? 'catalogue.edit' : 'catalogue.view')}
                      </Button>
                      {isAdmin && !isProduct(entry) && (
                        <Button
                          type="button"
                          variant="danger"
                          aria-label={t('catalogue.removeNamed', { name: name(entry) })}
                          onClick={() => {
                            setMessage(null);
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
      <CatalogueRefresh refresh={refresh} />
    </div>
  );
}
