import type { MulchCatalogue, MulchType } from '@/domain/catalogue/mulchCatalogue';
import { CatalogueSiblingNavigation } from '@/features/catalogue/components/CatalogueSiblingNavigation';
import { useCatalogueSaved } from '@/features/catalogue/hooks/useCatalogueSaved';
import { saveMulchType } from '@/features/catalogue/mulch-materials/api/mulchCatalogueRepository';
import type { MulchEditing } from '@/features/catalogue/mulch-materials/types/mulchEditing';
import { useWorkspaceNavigation } from '@/shared/navigation/workspaceNavigationContext';

import { MulchTypeForm } from './MulchTypeForm';

type Props = {
  data: MulchCatalogue;
  editing: MulchEditing;
  onOpen: (editing: MulchEditing) => void;
  onCancel: () => void;
  onSaved: (entry: MulchType) => void;
};

/** A material's form, with links to the previous and next material of its group. */
export function MulchTypeDetail({ data, editing, onOpen, onCancel, onSaved }: Props) {
  const navigation = useWorkspaceNavigation();
  const catalogueSaved = useCatalogueSaved();
  const sequence = editing.sequence ?? [];
  const index = sequence.indexOf(editing.current?.id ?? '');
  const previous = index > 0 ? data.types.find((item) => item.id === sequence[index - 1]) : undefined;
  const next = index >= 0 ? data.types.find((item) => item.id === sequence[index + 1]) : undefined;
  function open(item: MulchType) {
    const action = () => onOpen({ current: item, sequence, formKey: item.id });
    if (navigation) navigation.request(action);
    else action();
  }
  return (
    <MulchTypeForm
      key={editing.formKey}
      readOnly={!data.isAdmin}
      catalogue={data}
      current={editing.current}
      onCancel={onCancel}
      navigation={
        editing.current && sequence.length ? (
          <CatalogueSiblingNavigation
            onPrevious={previous ? () => open(previous) : undefined}
            onNext={next ? () => open(next) : undefined}
          />
        ) : undefined
      }
      onSave={async (details) => {
        // The form takes the saved version first: it holds even when the list cannot be read again.
        onSaved(await saveMulchType(details, editing.current));
        await catalogueSaved();
      }}
    />
  );
}
