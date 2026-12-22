import type { MulchCatalogue, MulchType } from '@/domain/catalogue/mulchCatalogue';
import { CatalogueSiblingNavigation } from '@/features/catalogue/components/CatalogueSiblingNavigation';
import type { CatalogueDetail } from '@/features/catalogue/types/catalogueView';
import { entriesBeside } from '@/features/catalogue/utils/catalogueList';
import { useWorkspaceNavigation } from '@/shared/navigation/workspaceNavigationContext';

import { MulchTypeForm } from './MulchTypeForm';

type Props = {
  data: MulchCatalogue;
  detail: CatalogueDetail<MulchType>;
  readOnly: boolean;
  onOpen: (detail: CatalogueDetail<MulchType>) => void;
  onCancel: () => void;
  onSaved: (entry: MulchType, readAgain: boolean) => void;
};

/** A material's form, with links to the previous and next material of its group. */
export function MulchTypeDetail({ data, detail, readOnly, onOpen, onCancel, onSaved }: Props) {
  const navigation = useWorkspaceNavigation();
  const { previous, next } = entriesBeside(detail, data.types);
  function open(item: MulchType) {
    const action = () => onOpen({ current: item, sequence: detail.sequence, key: item.id });
    if (navigation) navigation.request(action);
    else action();
  }
  return (
    <MulchTypeForm
      key={detail.key}
      readOnly={readOnly}
      catalogue={data}
      current={detail.current}
      onCancel={onCancel}
      navigation={
        detail.current && detail.sequence.length ? (
          <CatalogueSiblingNavigation
            onPrevious={previous ? () => open(previous) : undefined}
            onNext={next ? () => open(next) : undefined}
          />
        ) : undefined
      }
      onSaved={onSaved}
    />
  );
}
