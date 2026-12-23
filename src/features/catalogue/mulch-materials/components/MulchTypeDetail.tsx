import type { MulchCatalogue, MulchType } from '@/domain/catalogue/mulchCatalogue';
import { CatalogueSiblingNavigation } from '@/features/catalogue/components/CatalogueSiblingNavigation';
import type { CatalogueDetail } from '@/features/catalogue/types/catalogueView';
import { entriesBeside } from '@/features/catalogue/utils/catalogueList';
import { useWorkspaceNavigation } from '@/shared/navigation/workspaceNavigationContext';

import { MulchTypeForm } from './MulchTypeForm';
import { MulchTypeReading } from './MulchTypeReading';

type Props = {
  catalogue: MulchCatalogue;
  detail: CatalogueDetail<MulchType>;
  readOnly: boolean;
  onOpen: (detail: CatalogueDetail<MulchType>) => void;
  onCancel: () => void;
  onSaved: (entry: MulchType, readAgain: boolean) => void;
};

/** A material's page, the form for an administrator and text for a reader, with links to the previous and next of its group. */
export function MulchTypeDetail({ catalogue, detail, readOnly, onOpen, onCancel, onSaved }: Props) {
  const navigation = useWorkspaceNavigation();
  const { previous, next } = entriesBeside(detail, catalogue.types);
  function open(item: MulchType) {
    const action = () => onOpen({ current: item, sequence: detail.sequence, key: item.id });
    navigation.requestLeave(action);
  }
  const links =
    detail.current && detail.sequence.length ? (
      <CatalogueSiblingNavigation
        onPrevious={previous ? () => open(previous) : undefined}
        onNext={next ? () => open(next) : undefined}
      />
    ) : undefined;
  if (readOnly)
    return (
      detail.current && (
        <MulchTypeReading catalogue={catalogue} material={detail.current} onBack={onCancel} navigation={links} />
      )
    );
  return (
    <MulchTypeForm
      key={detail.key}
      catalogue={catalogue}
      current={detail.current}
      onCancel={onCancel}
      navigation={links}
      onSaved={onSaved}
    />
  );
}
