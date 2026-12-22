import { useInspectionCommands, useInspectionShown } from '@/features/actual-state/hooks/inspectionContext';
import { ComposterForm } from '@/features/composters/components/ComposterForm';
import { gardenCanvasId } from '@/features/layout-editor/garden/components/GardenCanvas';
import { errorText } from '@/shared/errors/dataError';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { EditorSidebar } from '@/shared/ui/EditorSidebar';

/** The side panel that adds a composter to today's record or edits the selected one. */
export function ComposterEditor() {
  const { t } = useI18n();
  const scene = useInspectionShown();
  const commands = useInspectionCommands();
  const { addingComposter, editingComposter, panels } = scene;
  const busy = scene.props.screen.busy;
  return (
    <EditorSidebar
      id={addingComposter ? 'garden-add-composter' : 'garden-edit-composter'}
      title={t(addingComposter ? 'composter.add' : 'composter.edit')}
      closeDisabled={busy}
      focusTarget={addingComposter ? 'garden-add-composter-button' : gardenCanvasId}
      onClose={commands.closeEditor}
    >
      <ComposterForm
        key={editingComposter?.id}
        bin={editingComposter}
        beds={scene.document?.beds ?? []}
        disabled={busy}
        onSave={commands.saveComposter}
        onRemove={commands.removeComposter}
      />
      {panels.removeError && <p role="alert">{errorText(panels.removeError, t)}</p>}
    </EditorSidebar>
  );
}
