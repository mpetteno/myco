import { useI18n } from '../../shared/i18n/I18nProvider';
import { useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { User } from '@supabase/supabase-js';
import { EditorScreen } from '../../shared/ui/EditorScreen';
import { PageHeader } from '../../shared/ui/PageHeader';
import { Button } from '../../shared/ui/Button';
import { FieldScope } from '../../shared/ui/FieldScope';
import { PageBackScope, usePageBackRegistry } from '../../shared/navigation/PageBackNavigation';
import { WorkspaceNav, useGuardedBack, useWorkspaceNavigation } from '../../shared/navigation/WorkspaceNavigation';
import { ThemeToggle } from '../appearance/ThemeToggle';
import { usePhoneLayout } from '../../shared/hooks/usePhoneLayout';
import { GrowingCalendar } from '../catalogue-reference/GrowingCalendar';
import type { SavedGarden } from '../gardens/gardenDocument';
import { loadGarden } from '../gardens/gardenRepository';
import { loadGardenEvent } from '../history/historyRepository';
import type { GardenEventSnapshot } from '../history/gardenHistory';
import { CalendarSync } from './CalendarSync';
import { CalendarHistoryView } from './CalendarHistoryView';
import { WorkCalendar } from './WorkCalendar';
import type { TimelineWorkCalendar } from './WorkCalendar';
import type { WorkEntry } from './workModel';

export function CalendarPage({ user, garden, backLabel, onBack, active, timeline }: {
  user: User; garden: SavedGarden; backLabel: string; onBack: () => void; active: boolean;
  timeline?: TimelineWorkCalendar & { overlay?: ReactNode };
}) {
  const { t } = useI18n();
  const phone = usePhoneLayout();
  const [view, setView] = useState<'work' | 'seasonal'>('work'), [seasonalVisited, setSeasonalVisited] = useState(false);
  const [preview, setPreview] = useState<{ garden: SavedGarden; event: GardenEventSnapshot }>();
  const [syncGardenId, setSyncGardenId] = useState<string>();
  const owner = garden.ownerId === user.id;
  const [planRequest, setPlanRequest] = useState<{ title: string; revision: number }>();
  const guardedBack = useGuardedBack(onBack), navigation = useWorkspaceNavigation();
  const back = timeline ? onBack : guardedBack;
  const { back: detailBack, register } = usePageBackRegistry();
  const activeRef = useRef(active); activeRef.current = active;
  function changeView(next: 'work' | 'seasonal') {
    const change = () => { if (next === 'seasonal') setSeasonalVisited(true); setView(next); };
    if (navigation && !timeline) navigation.request(change); else change();
  }
  async function openHistory(entry: WorkEntry) {
    if (!entry.event) return;
    const [saved, event] = await Promise.all([loadGarden(entry.gardenId), loadGardenEvent(entry.gardenId, entry.event.id)]);
    if (activeRef.current) setPreview({ garden: saved, event });
  }
  const covered = !!preview || !!timeline?.overlay;
  const views = <nav aria-label={t('calendar.views')} className="grid w-full grid-cols-2 gap-2">
    <Button variant={view === 'work' ? 'primary' : 'secondary'} className={phone ? 'py-1!' : undefined}
      aria-pressed={view === 'work'} onClick={() => changeView('work')}>{t('calendar.work')}</Button>
    <Button variant={view === 'seasonal' ? 'primary' : 'secondary'} className={phone ? 'py-1!' : undefined}
      aria-pressed={view === 'seasonal'} onClick={() => changeView('seasonal')}>{t('calendar.seasonal')}</Button>
  </nav>;
  return <>
    <div hidden={covered} inert={covered} className="h-full">
      <EditorScreen toolbar={null} header={<PageHeader title={t('editor.calendar')} subtitle={view === 'work' ? `${garden.name} · ${t('calendar.work')}` : `${garden.name} · ${garden.location?.displayName ?? t('calendar.setLocation')}`}
        back={view === 'seasonal' ? detailBack ?? { label: backLabel, onClick: back } : { label: backLabel, onClick: back }} actions={<><ThemeToggle /><WorkspaceNav /></>} />}>
        <div data-page-scroll className="min-h-0 flex-1 overflow-y-auto overscroll-contain"><div className={phone ? 'phone-content space-y-6' : 'mx-auto max-w-5xl space-y-4 p-4 sm:p-6'}>
          {views}
          <FieldScope prefix={view === 'work' ? '' : 'hidden-work-'}><div hidden={view !== 'work'} inert={view !== 'work'}><WorkCalendar garden={garden} userId={user.id} planRequest={planRequest} visible={active && !covered && view === 'work'} onOpenHistory={openHistory} onOpenSync={owner ? () => setSyncGardenId(garden.id) : undefined} timeline={timeline} /></div></FieldScope>
          <FieldScope prefix={view === 'seasonal' ? '' : 'hidden-seasonal-'}><div hidden={view !== 'seasonal'} inert={view !== 'seasonal'}>
            <PageBackScope register={register} enabled={active && !covered && view === 'seasonal'} defaultLabel={t('calendar.backSeasonal')}>{seasonalVisited && <GrowingCalendar userId={user.id} garden={garden} onPlan={title => { setView('work'); setPlanRequest(previous => ({ title, revision: (previous?.revision ?? 0) + 1 })); }} />}</PageBackScope>
          </div></FieldScope>
        </div></div>
      </EditorScreen>
    </div>
    {active && owner && syncGardenId === garden.id && <CalendarSync gardenId={garden.id} gardenName={garden.name} onClose={() => setSyncGardenId(undefined)} />}
    {timeline?.overlay}
    {preview && <CalendarHistoryView user={user} garden={preview.garden} event={preview.event} onBack={() => setPreview(undefined)} />}
  </>;
}
