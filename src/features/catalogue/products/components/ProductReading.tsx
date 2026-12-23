import type { ReactNode } from 'react';

import { formatAmount } from '@/domain/catalogue/productCatalogue';
import type { ProductCatalogue } from '@/domain/catalogue/productCatalogue';
import { EntryReading } from '@/features/catalogue/components/EntryReading';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { isProduct } from '@/features/catalogue/products/utils/productEntry';
import type { ProductEntry } from '@/features/catalogue/products/utils/productEntry';
import { productEntryName } from '@/features/catalogue/products/utils/productList';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { PhotoPreview } from '@/shared/photos/PhotoPreview';

type Props = { catalogue: ProductCatalogue; entry: ProductEntry; onBack: () => void; navigation: ReactNode };

/** The page of a product, or of a product category, for a person who may only read the catalogue. */
export function ProductReading({ catalogue, entry, onBack, navigation }: Props) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const product = isProduct(entry) ? entry : undefined;
  const category = product && catalogue.categories.find((item) => item.id === product.category_id);
  const { rate_amount: amount, rate_unit: unit } = entry;
  const title = productEntryName(entry, display);
  return (
    <EntryReading
      title={title}
      onBack={onBack}
      navigation={navigation}
      values={[
        { label: t('product.category'), value: category ? display.productCategory(category) : '' },
        {
          label: t(product ? 'product.rate' : 'product.categoryRate'),
          value: amount && unit ? formatAmount(amount, unit, locale) : '',
        },
        {
          label: t('catalogue.label.notes'),
          value: product
            ? display.field('products', { id: product.id, version: product.version }, 'notes', product.notes)
            : '',
          wide: true,
        },
      ]}
    >
      {product && (product.photo_path || product.archived) && (
        <>
          {product.photo_path && <PhotoPreview path={product.photo_path} name={title} />}
          {product.archived && <p className="text-sm">{t('product.archived')}</p>}
        </>
      )}
    </EntryReading>
  );
}
