import { useState } from 'react';

import type { ProductCategory } from '@/domain/catalogue/productCatalogue';
import { removeCatalogueEntry } from '@/features/catalogue/api/catalogueRemovalRepository';
import { CatalogueDescription } from '@/features/catalogue/components/CatalogueDescription';
import { CatalogueEntryRow } from '@/features/catalogue/components/CatalogueEntryRow';
import { CatalogueRemovalDialog } from '@/features/catalogue/components/CatalogueRemovalDialog';
import { useDetailFocus } from '@/features/catalogue/hooks/useDetailFocus';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import { useGroundCatalogue } from '@/features/catalogue/products/api/groundRepository';
import type { GroundDetail } from '@/features/catalogue/products/types/groundDetail';
import { type GroundSection, type GroundEntry, isProduct } from '@/features/catalogue/products/utils/groundEntry';
import { groundEntryName, groundGroups, matchingGroundEntries } from '@/features/catalogue/products/utils/groundList';
import { useDetailScroll } from '@/shared/hooks/useDetailScroll';
import { useShownAgain } from '@/shared/hooks/useReloadWhenShown';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { SuccessText } from '@/shared/ui/SuccessText';
import { TextField } from '@/shared/ui/TextField';

import { GroundEntryDetail } from './GroundEntryDetail';

export function GroundCataloguePanel({ userId, section }: { userId: string; section: GroundSection }) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  // Shown again after another section, it loads again and keeps the rows on screen meanwhile.
  const result = useGroundCatalogue(userId, { refresh: useShownAgain() });
  const [query, setQuery] = useState('');
  const [removing, setRemoving] = useState<ProductCategory>();
  const [message, setMessage] = useState('');
  const [detail, setDetail] = useState<GroundDetail>();
  const detailScroll = useDetailScroll(!detail && !!result.data);
  const container = useDetailFocus(detail?.key);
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

  const { categories, isAdmin } = result.data;
  const name = (entry: GroundEntry) => groundEntryName(entry, display);
  if (detail)
    return (
      <div ref={container}>
        <GroundEntryDetail
          section={section}
          catalogue={result.data}
          detail={detail}
          onOpen={setDetail}
          onBack={() => {
            detailScroll.restore();
            setDetail(undefined);
          }}
          onSaved={(entry) => {
            setDetail({ ...detail, current: entry });
            result.retry();
          }}
        />
      </div>
    );
  const list = { catalogue: result.data, section, display };
  const filtered = matchingGroundEntries({ ...list, query: query.trim().toLocaleLowerCase(locale), locale });
  const groups = groundGroups(list, filtered, t('catalogue.unclassified'));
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
