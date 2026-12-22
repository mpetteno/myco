import type { GroundCatalogue } from '@/domain/catalogue/productCatalogue';
import { CatalogueSiblingNavigation } from '@/features/catalogue/components/CatalogueSiblingNavigation';
import type { GroundEntry, GroundSection } from '@/features/catalogue/products/utils/groundEntry';
import type { CatalogueDetail } from '@/features/catalogue/types/catalogueView';
import { entriesBeside } from '@/features/catalogue/utils/catalogueList';
import { useWorkspaceNavigation } from '@/shared/navigation/workspaceNavigationContext';

import { GroundCatalogueForm } from './GroundCatalogueForm';

type Props = {
  section: GroundSection;
  catalogue: GroundCatalogue;
  detail: CatalogueDetail<GroundEntry>;
  readOnly: boolean;
  onOpen: (detail: CatalogueDetail<GroundEntry>) => void;
  onBack: () => void;
  onSaved: (entry: GroundEntry) => void;
};

/** The form of a product or a category, with links to the previous and next entry of its group. */
export function GroundEntryDetail({ section, catalogue, detail, readOnly, onOpen, onBack, onSaved }: Props) {
  const navigation = useWorkspaceNavigation();
  const entries: readonly GroundEntry[] = section === 'products' ? catalogue.products : catalogue.categories;
  const { previous, next } = entriesBeside(detail, entries);
  function open(item: GroundEntry) {
    const action = () => onOpen({ current: item, sequence: detail.sequence, key: item.id });
    if (navigation) navigation.request(action);
    else action();
  }
  return (
    <GroundCatalogueForm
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
