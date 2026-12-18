import type { Bed } from '@/domain/layout/bed';
import type { GardenSaveStatus } from '@/features/gardens/utils/GardenSaveQueue';
import type { EditorHeaderRenderer } from '@/features/layout-editor/garden/types/editorHeader';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { EditHistoryActions } from '@/shared/ui/EditHistoryActions';

type BedEditorHeaderProps = {
  bed: Bed;
  /** How many plants the plan places. */
  count: number;
  /** The workspace's header. */
  renderHeader: EditorHeaderRenderer;
  /** How saving the plan goes. */
  save: { status: GardenSaveStatus };
  /** The way back; leaving disables it while the editor leaves. */
  navigation: { backLabel?: string; onBack: () => void; leaving: boolean };
  history: { canUndo: boolean; onUndo: () => void; canRedo: boolean; onRedo: () => void };
};

/** The bed editor's header: the bed's name and size, saving, Undo and Redo, and the way back. */
export function BedEditorHeader({ bed, count, renderHeader, save, navigation, history }: BedEditorHeaderProps) {
  const { status } = save;
  const { backLabel, onBack, leaving } = navigation;
  const { canUndo, onUndo, canRedo, onRedo } = history;
  const { t } = useI18n();
  return renderHeader({
    title: bed.name,
    subtitle: `${bed.widthCm} × ${bed.lengthCm} cm · ${t('editor.plants', { count })}`,
    status:
      status.state === 'error' ? (
        <span role="alert" className="text-xs text-red-700 dark:text-red-400">
          {t('editor.saveFailed')}
        </span>
      ) : undefined,
    focusKey: bed.id,
    bedId: bed.id,
    disabled: leaving,
    backLabel: backLabel ?? t('editor.backGarden'),
    back: onBack,
    actions: (
      <EditHistoryActions canUndo={canUndo} canRedo={canRedo} onUndo={onUndo} onRedo={onRedo} disabled={leaving} />
    ),
  });
}
