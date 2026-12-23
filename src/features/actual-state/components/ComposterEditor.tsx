import { useState } from 'react';

import { useActualStateCommands, useActualStateShown } from '@/features/actual-state/hooks/actualStateContext';
import { ComposterForm } from '@/features/composters/components/ComposterForm';
import { gardenCanvasId } from '@/features/layout-editor/garden/components/GardenCanvas';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { ConfirmSheet } from '@/shared/ui/ConfirmSheet';
import { EditorSidebar } from '@/shared/ui/EditorSidebar';

/** The side panel that adds a composter to today's record or edits the selected one. */
export function ComposterEditor() {
  const { t } = useI18n();
  const shown = useActualStateShown();
  const commands = useActualStateCommands();
  const [removing, setRemoving] = useState(false);
  const { addingComposter, editingComposter } = shown;
  const { removeComposter } = commands;
  const busy = shown.props.screen.busy;
  return (
    <EditorSidebar
      id={addingComposter ? 'garden-add-composter' : 'garden-edit-composter'}
      title={t(addingComposter ? 'composter.add' : 'composter.edit')}
      closeDisabled={busy}
      // A saved composter takes the focus with it, to the drawing it is selected on.
      focusTarget={addingComposter && !busy ? 'garden-add-composter-button' : gardenCanvasId}
      onClose={commands.closeEditor}
    >
      <ComposterForm
        key={editingComposter?.id}
        composter={editingComposter}
        beds={shown.scene?.beds ?? []}
        disabled={busy}
        onSave={commands.saveComposter}
        onRemove={removeComposter && (() => setRemoving(true))}
      />
      {removing && editingComposter && removeComposter && (
        <ConfirmSheet
          title={t('composter.confirmRemove', { name: editingComposter.name })}
          actionLabel={t('composter.remove')}
          busyLabel={t('composter.removing')}
          onCancel={() => setRemoving(false)}
          onConfirm={async () => {
            const refused = await removeComposter();
            if (refused) throw refused;
            setRemoving(false);
          }}
        >
          <p>{t('composter.removalRecorded')}</p>
        </ConfirmSheet>
      )}
    </EditorSidebar>
  );
}
