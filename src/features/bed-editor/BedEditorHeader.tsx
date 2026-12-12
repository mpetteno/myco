import { usePhoneLayout } from '../../shared/hooks/usePhoneLayout';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { EditHistoryActions } from '../../shared/ui/EditHistoryActions';
import { WorkspaceNav } from '../../shared/navigation/WorkspaceNavigation';
import { ThemeToggle } from '../appearance/ThemeToggle';
import { useEffect, useRef } from 'react';
import type { Bed } from '../beds/bed';
import type { GardenSaveStatus } from '../gardens/GardenSaveQueue';
import { PlanSaveStatus } from './PlanSaveStatus';
import { PageHeader } from '../../shared/ui/PageHeader';
import type { User } from '@supabase/supabase-js';

import type { EditorHeaderRenderer } from '../garden-timeline/WorkspaceHeader';
type BedEditorHeaderProps = { renderHeader?: EditorHeaderRenderer; gardenName?: string; bed: Bed; count: number; dirty: boolean; status: GardenSaveStatus; backLabel?: string;
  user?: User; onOpenCalendar?: () => void;
  leaving: boolean; onBack: () => void; historyDraft?: boolean; readOnly?: boolean; canUndo: boolean; onUndo: () => void; canRedo: boolean; onRedo: () => void };

export function BedEditorHeader({ gardenName, bed, count, dirty, status, leaving, onBack, backLabel, historyDraft, readOnly, canUndo, onUndo, canRedo, onRedo, renderHeader, user, onOpenCalendar }: BedEditorHeaderProps) {
  const { t } = useI18n();
  const phone = usePhoneLayout();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, [bed.id]);
  if (renderHeader) return renderHeader({
    title: bed.name,
    subtitle: `${bed.widthCm} × ${bed.lengthCm} cm · ${t('editor.plants', { count })}`,
    status: !readOnly && (dirty || status.state === 'error') ? <PlanSaveStatus status={status} dirty={dirty} compact /> : undefined,
    focusKey: bed.id, bedId: bed.id, disabled: leaving, backLabel: backLabel ?? t('editor.backGarden'), back: onBack,
    actions: <EditHistoryActions canUndo={canUndo} canRedo={canRedo} onUndo={onUndo} onRedo={onRedo} disabled={leaving} />,
  });
  const historyActions = <EditHistoryActions canUndo={canUndo} canRedo={canRedo} onUndo={onUndo} onRedo={onRedo} disabled={leaving} />;
  const saveStatus = readOnly ? t('editor.historyReadOnly') : historyDraft ? t('editor.historyDraft') : <PlanSaveStatus status={status} dirty={dirty} compact />;
  return <><PageHeader title={bed.name} headingRef={heading} back={{ label: backLabel ?? t('editor.backGarden'), onClick: onBack, disabled: leaving }}
    subtitle={<>{gardenName && `${gardenName} · `}{bed.widthCm} × {bed.lengthCm} cm · {t('editor.plants', { count })}</>}
    status={saveStatus} actions={<>
    {!phone && historyActions}
    <ThemeToggle /><WorkspaceNav user={user} onOpenCalendar={onOpenCalendar} calendarDisabled={leaving} />
  </>} />
    {phone && <div className="phone-editor-controls">{historyActions}{saveStatus}</div>}
  </>;
}
