import { useState } from 'react';

import type { PreparationRate } from '@/domain/catalogue/productCatalogue';
import { formatAmount } from '@/domain/catalogue/productCatalogue';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import { useGroundCatalogue } from '@/features/catalogue/products/api/groundRepository';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

import { PreparationRateForm } from './PreparationRateForm';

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
  const catalogue = useGroundCatalogue(userId, { enabled: open });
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
