import type { GardenEditorModel } from '@/features/layout-editor/garden/types/gardenEditor';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { WorkspaceNav } from '@/shared/navigation/WorkspaceNav';
import { ThemeToggle } from '@/shared/theme/ThemeToggle';
import { EditHistoryActions } from '@/shared/ui/EditHistoryActions';
import { PageHeader } from '@/shared/ui/PageHeader';

type Props = { editor: GardenEditorModel };

/** The garden editor's phone header, with Undo and Redo below it. */
export function GardenPhoneHeader({ editor }: Props) {
  const { t } = useI18n();
  const { layout, leave, settingsPending, handlers, persistence } = editor;
  const onOpenCalendar = editor.actions.onOpenCalendar ? () => void leave.openCalendar() : undefined;
  return (
    <>
      <PageHeader
        title={layout.name}
        back={{
          label: t('catalogue.backToGardens'),
          disabled: leave.leaving,
          onClick: () => void leave.chooseGardens(),
        }}
        actions={
          <>
            <ThemeToggle />
            <WorkspaceNav
              user={editor.user}
              phoneMenu
              beforeSignOut={leave.beforeSignOut}
              onChooseGardens={() => void leave.chooseGardens()}
              onOpenCalendar={onOpenCalendar}
              calendarDisabled={leave.leaving || settingsPending}
            />
          </>
        }
      />
      <div className="phone-editor-controls">
        <EditHistoryActions
          canUndo={layout.canUndo}
          canRedo={layout.canRedo}
          onUndo={handlers.undo}
          onRedo={handlers.redo}
          disabled={leave.leaving || !!persistence.status.conflict}
        />
      </div>
    </>
  );
}
