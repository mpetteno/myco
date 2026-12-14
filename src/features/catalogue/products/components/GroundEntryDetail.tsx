import type { GroundCatalogue } from '@/domain/catalogue/productCatalogue';
import { CatalogueSiblingNavigation } from '@/features/catalogue/components/CatalogueSiblingNavigation';
import type { GroundDetail } from '@/features/catalogue/products/types/groundDetail';
import type { GroundEntry, GroundSection } from '@/features/catalogue/products/utils/groundEntry';
import { useWorkspaceNavigation } from '@/shared/navigation/workspaceNavigationContext';

import { GroundCatalogueForm } from './GroundCatalogueForm';

type Props = {
  section: GroundSection;
  catalogue: GroundCatalogue;
  detail: GroundDetail;
  onOpen: (detail: GroundDetail) => void;
  onBack: () => void;
  onSaved: (entry: GroundEntry) => void;
};

/** The form of a product or a category, with links to the previous and next entry of its group. */
export function GroundEntryDetail({ section, catalogue, detail, onOpen, onBack, onSaved }: Props) {
  const navigation = useWorkspaceNavigation();
  const entries: readonly GroundEntry[] = section === 'products' ? catalogue.products : catalogue.categories;
  const { current, sequence } = detail;
  const index = current ? sequence.indexOf(current.id) : -1;
  const previous = index > 0 ? entries.find((item) => item.id === sequence[index - 1]) : undefined;
  const next = index >= 0 ? entries.find((item) => item.id === sequence[index + 1]) : undefined;
  function open(item: GroundEntry) {
    const action = () => onOpen({ current: item, sequence, key: item.id });
    if (navigation) navigation.request(action);
    else action();
  }
  return (
    <GroundCatalogueForm
      key={detail.key}
      section={section}
      current={current}
      readOnly={!catalogue.isAdmin}
      catalogue={catalogue}
      onBack={onBack}
      onSaved={onSaved}
      navigation={
        current && sequence.length ? (
          <CatalogueSiblingNavigation
            onPrevious={previous ? () => open(previous) : undefined}
            onNext={next ? () => open(next) : undefined}
          />
        ) : undefined
      }
    />
  );
}
