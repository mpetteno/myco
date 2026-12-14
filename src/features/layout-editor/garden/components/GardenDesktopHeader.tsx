import type { GardenEditorModel } from '@/features/layout-editor/garden/types/gardenEditor';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { WorkspaceNav } from '@/shared/navigation/WorkspaceNav';
import { ThemeToggle } from '@/shared/theme/ThemeToggle';
import { EditHistoryActions } from '@/shared/ui/EditHistoryActions';

type Props = { editor: GardenEditorModel };

/** The desktop header of the garden editor opened on its own: the garden picker, Undo and Redo, and the menu. */
export function GardenDesktopHeader({ editor }: Props) {
  const { t } = useI18n();
  const { layout, leave, persistence, settingsPending, handlers } = editor;
  return (
    <header
      data-page-header
      className="flex h-18 shrink-0 items-center gap-2 border-b border-stone-200 bg-white px-2 sm:grid sm:grid-cols-[16rem_minmax(0,1fr)_16rem] sm:px-4 dark:border-stone-800 dark:bg-stone-900"
    >
      <div className="contents sm:flex sm:min-w-0 sm:items-center">
        <h1 className="sr-only text-base leading-6 font-semibold text-green-800 sm:not-sr-only sm:shrink-0 dark:text-green-400">
          Myco
        </h1>
      </div>
      <button
        type="button"
        disabled={leave.leaving}
        onClick={() => void leave.chooseGardens()}
        aria-label={t('editor.chooseGarden', { name: layout.name })}
        aria-haspopup="dialog"
        title={t('editor.chooseGardenTitle')}
        className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg px-2 text-center hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-green-600 disabled:cursor-default disabled:opacity-50 dark:hover:bg-stone-800"
      >
        <span className="min-w-0">
          <span title={layout.name} className="block truncate text-base leading-6 font-semibold">
            {layout.name}
          </span>
        </span>
        <svg
          aria-hidden="true"
          className="shrink-0"
          width="12"
          height="12"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
      <div className="flex shrink-0 items-center justify-end gap-1 sm:gap-2">
        <EditHistoryActions
          canUndo={layout.canUndo}
          canRedo={layout.canRedo}
          onUndo={handlers.undo}
          onRedo={handlers.redo}
          disabled={leave.leaving || !!persistence.status.conflict}
        />
        <ThemeToggle />
        <WorkspaceNav
          user={editor.user}
          beforeSignOut={leave.beforeSignOut}
          onChooseGardens={() => void leave.chooseGardens()}
          onOpenCalendar={editor.actions.onOpenCalendar ? () => void leave.openCalendar() : undefined}
          calendarDisabled={leave.leaving || settingsPending}
        />
      </div>
    </header>
  );
}
