import type { Bed } from '@/domain/layout/bed';
import type { GardenSaveStatus } from '@/features/gardens/utils/GardenSaveQueue';
import type { BedPlanHistory } from '@/features/layout-editor/bed/hooks/useBedEditor';
import type { BedPageBack } from '@/features/layout-editor/bed/hooks/useBedPage';
import type { EditorHeaderRenderer } from '@/features/layout-editor/garden/types/editorHeader';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { EditHistoryActions } from '@/shared/ui/EditHistoryActions';
import { formatSize } from '@/shared/units/length';

type BedEditorHeaderProps = {
  bed: Bed;
  /** How many plants the plan places. */
  plantCount: number;
  /** The workspace's header. */
  renderHeader: EditorHeaderRenderer;
  /** How saving the plan goes. */
  status: GardenSaveStatus;
  back: BedPageBack;
  /** Disables the way back and Undo and Redo while the editor leaves. */
  leaving: boolean;
  history: BedPlanHistory;
};

/** The bed editor's header: the bed's name and size, saving, Undo and Redo, and the way back. */
export function BedEditorHeader({
  bed,
  plantCount,
  renderHeader,
  status,
  back,
  leaving,
  history,
}: BedEditorHeaderProps) {
  const { t, locale } = useI18n();
  return renderHeader({
    title: bed.name,
    subtitle: `${formatSize(bed, locale)} · ${t('editor.plants', { count: plantCount })}`,
    status:
      status.state === 'error' ? (
        <span role="alert" className="text-xs text-red-700 dark:text-red-400">
          {t('editor.saveFailed')}
        </span>
      ) : undefined,
    focusKey: bed.id,
    bedId: bed.id,
    disabled: leaving,
    backLabel: back.label ?? t('editor.backGarden'),
    back: back.go,
    actions: (
      <EditHistoryActions
        canUndo={history.canUndo}
        canRedo={history.canRedo}
        onUndo={history.undo}
        onRedo={history.redo}
        disabled={leaving}
      />
    ),
  });
}
