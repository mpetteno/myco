import type { Bed } from '@/domain/layout/bed';
import type { EditorHeaderRenderer } from '@/features/garden-workspace/types/workspaceHeader';
import type { GardenSaveStatus } from '@/features/gardens/utils/GardenSaveQueue';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { EditHistoryActions } from '@/shared/ui/EditHistoryActions';

import { PlanSaveStatus } from './PlanSaveStatus';

type BedEditorHeaderProps = {
  bed: Bed;
  /** How many plants the plan places. */
  count: number;
  /** The workspace's header. */
  renderHeader: EditorHeaderRenderer;
  /** Whether the plan is unsaved and how saving goes. */
  save: { dirty: boolean; status: GardenSaveStatus };
  /** The way back; leaving disables it while the editor leaves. */
  navigation: { backLabel?: string; onBack: () => void; leaving: boolean };
  history: { canUndo: boolean; onUndo: () => void; canRedo: boolean; onRedo: () => void };
};

/** The bed editor's header: the bed's name and size, saving, Undo and Redo, and the way back. */
export function BedEditorHeader({ bed, count, renderHeader, save, navigation, history }: BedEditorHeaderProps) {
  const { dirty, status } = save;
  const { backLabel, onBack, leaving } = navigation;
  const { canUndo, onUndo, canRedo, onRedo } = history;
  const { t } = useI18n();
  return renderHeader({
    title: bed.name,
    subtitle: `${bed.widthCm} × ${bed.lengthCm} cm · ${t('editor.plants', { count })}`,
    status: dirty || status.state === 'error' ? <PlanSaveStatus status={status} dirty={dirty} compact /> : undefined,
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
