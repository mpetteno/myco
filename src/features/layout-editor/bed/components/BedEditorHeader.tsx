import { useEffect, useRef } from 'react';

import type { Bed } from '@/domain/layout/bed';
import type { EditorHeaderRenderer } from '@/features/garden-workspace/components/header/WorkspaceHeader';
import type { GardenSaveStatus } from '@/features/gardens/utils/GardenSaveQueue';
import type { AppUser } from '@/shared/account/appUser';
import { usePhoneLayout } from '@/shared/hooks/usePhoneLayout';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { WorkspaceNav } from '@/shared/navigation/WorkspaceNavigation';
import { ThemeToggle } from '@/shared/theme/ThemeToggle';
import { EditHistoryActions } from '@/shared/ui/EditHistoryActions';
import { PageHeader } from '@/shared/ui/PageHeader';

import { PlanSaveStatus } from './PlanSaveStatus';

type BedEditorHeaderProps = {
  renderHeader?: EditorHeaderRenderer;
  gardenName?: string;
  bed: Bed;
  count: number;
  dirty: boolean;
  status: GardenSaveStatus;
  backLabel?: string;
  user?: AppUser;
  onOpenCalendar?: () => void;
  leaving: boolean;
  onBack: () => void;
  historyDraft?: boolean;
  canUndo: boolean;
  onUndo: () => void;
  canRedo: boolean;
  onRedo: () => void;
};

export function BedEditorHeader({
  gardenName,
  bed,
  count,
  dirty,
  status,
  leaving,
  onBack,
  backLabel,
  historyDraft,
  canUndo,
  onUndo,
  canRedo,
  onRedo,
  renderHeader,
  user,
  onOpenCalendar,
}: BedEditorHeaderProps) {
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
        headingRef={heading}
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
