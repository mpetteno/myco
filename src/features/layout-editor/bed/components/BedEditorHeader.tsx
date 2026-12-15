import { useEffect, useRef } from 'react';

import type { Bed } from '@/domain/layout/bed';
import type { EditorHeaderRenderer } from '@/features/garden-workspace/types/workspaceHeader';
import type { GardenSaveStatus } from '@/features/gardens/utils/GardenSaveQueue';
import type { AppUser } from '@/shared/account/appUser';
import { usePhoneLayout } from '@/shared/hooks/usePhoneLayout';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { WorkspaceNav } from '@/shared/navigation/WorkspaceNav';
import { ThemeToggle } from '@/shared/theme/ThemeToggle';
import { EditHistoryActions } from '@/shared/ui/EditHistoryActions';
import { PageHeader } from '@/shared/ui/PageHeader';

import { PlanSaveStatus } from './PlanSaveStatus';

type BedEditorHeaderProps = {
  bed: Bed;
  /** How many plants the plan places. */
  count: number;
  /** The workspace's header, the garden's name, and the account menu. */
  frame: { renderHeader?: EditorHeaderRenderer; gardenName?: string; user?: AppUser; onOpenCalendar?: () => void };
  /** Whether the plan is unsaved, how saving goes, and whether a version from history is shown. */
  save: { dirty: boolean; status: GardenSaveStatus; historyDraft?: boolean };
  /** The way back; leaving disables it while the editor leaves. */
  navigation: { backLabel?: string; onBack: () => void; leaving: boolean };
  history: { canUndo: boolean; onUndo: () => void; canRedo: boolean; onRedo: () => void };
};

/** The bed editor's header: the bed's name and size, saving, Undo and Redo, and the way back. */
export function BedEditorHeader({ bed, count, frame, save, navigation, history }: BedEditorHeaderProps) {
  const { renderHeader, gardenName, user, onOpenCalendar } = frame;
  const { dirty, status, historyDraft } = save;
  const { backLabel, onBack, leaving } = navigation;
  const { canUndo, onUndo, canRedo, onRedo } = history;
  const { t } = useI18n();
  const phone = usePhoneLayout();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, [bed.id]);
  if (renderHeader)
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
  const historyActions = (
    <EditHistoryActions canUndo={canUndo} canRedo={canRedo} onUndo={onUndo} onRedo={onRedo} disabled={leaving} />
  );
  const saveStatus = historyDraft ? t('editor.historyDraft') : <PlanSaveStatus status={status} dirty={dirty} compact />;
  return (
    <>
      <PageHeader
        title={bed.name}
        back={{ label: backLabel ?? t('editor.backGarden'), onClick: onBack, disabled: leaving }}
        subtitle={
          <>
            {gardenName && `${gardenName} · `}
            {bed.widthCm} × {bed.lengthCm} cm · {t('editor.plants', { count })}
          </>
        }
        status={saveStatus}
        actions={
          <>
            {!phone && historyActions}
            <ThemeToggle />
            <WorkspaceNav user={user} onOpenCalendar={onOpenCalendar} calendarDisabled={leaving} />
          </>
        }
        heading={{ ref: heading }}
      />
      {phone && (
        <div className="phone-editor-controls">
          {historyActions}
          {saveStatus}
        </div>
      )}
    </>
  );
}
