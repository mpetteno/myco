import type { ProductCatalogue } from '@/domain/catalogue/productCatalogue';
import { CatalogueSiblingNavigation } from '@/features/catalogue/components/CatalogueSiblingNavigation';
import type { ProductEntry, ProductSection } from '@/features/catalogue/products/utils/productEntry';
import type { CatalogueDetail } from '@/features/catalogue/types/catalogueView';
import { entriesBeside } from '@/features/catalogue/utils/catalogueList';
import { useWorkspaceNavigation } from '@/shared/navigation/workspaceNavigationContext';

import { ProductCatalogueForm } from './ProductCatalogueForm';

type Props = {
  section: ProductSection;
  catalogue: ProductCatalogue;
  detail: CatalogueDetail<ProductEntry>;
  readOnly: boolean;
  onOpen: (detail: CatalogueDetail<ProductEntry>) => void;
  onBack: () => void;
  onSaved: (entry: ProductEntry) => void;
};

/** The form of a product or a category, with links to the previous and next entry of its group. */
export function ProductEntryDetail({ section, catalogue, detail, readOnly, onOpen, onBack, onSaved }: Props) {
  const navigation = useWorkspaceNavigation();
  const entries: readonly ProductEntry[] = section === 'products' ? catalogue.products : catalogue.categories;
  const { previous, next } = entriesBeside(detail, entries);
  function open(item: ProductEntry) {
    const action = () => onOpen({ current: item, sequence: detail.sequence, key: item.id });
    navigation.requestLeave(action);
  }
  return (
    <ProductCatalogueForm
      key={detail.key}
      section={section}
      current={detail.current}
      readOnly={readOnly}
      catalogue={catalogue}
      onBack={onBack}
      onSaved={onSaved}
      navigation={
        detail.current && detail.sequence.length ? (
          <CatalogueSiblingNavigation
            onPrevious={previous ? () => open(previous) : undefined}
            onNext={next ? () => open(next) : undefined}
          />
        ) : undefined
      }
    />
  );
}
