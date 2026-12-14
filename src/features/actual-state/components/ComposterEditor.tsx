import type { InspectionView } from '@/features/actual-state/hooks/useInspectionPage';
import { ComposterForm } from '@/features/composters/components/ComposterForm';
import { gardenCanvasId } from '@/features/layout-editor/garden/components/GardenCanvas';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { EditorSidebar } from '@/shared/ui/EditorSidebar';

type Props = { view: InspectionView };

/** The side panel that adds a composter to today's record or edits the selected one. */
export function ComposterEditor({ view }: Props) {
  const { t } = useI18n();
  const { scene, props, composterActions } = view;
  const { addingComposter, editingComposter, panels } = scene;
  const busy = props.screen.busy;
  return (
    <EditorSidebar
      open
      id={addingComposter ? 'garden-add-composter' : 'garden-edit-composter'}
      title={t(addingComposter ? 'composter.add' : 'composter.edit')}
      display={{ phoneFull: true }}
      close={{
        disabled: busy,
        focusTarget: addingComposter ? 'garden-add-composter-button' : gardenCanvasId,
        onClose: () => panels.setPanel(editingComposter ? 'composter' : undefined),
      }}
    >
      <ComposterForm
        key={editingComposter?.id}
        bin={editingComposter}
        beds={scene.document?.beds ?? []}
        disabled={busy}
        onSave={composterActions.save}
        onRemove={composterActions.remove}
      />
      {panels.removeError && <p role="alert">{panels.removeError}</p>}
    </EditorSidebar>
  );
}
