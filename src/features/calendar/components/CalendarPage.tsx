import { useState } from 'react';
import type { ReactNode } from 'react';

import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import type { TimelineWorkCalendar } from '@/features/calendar/types/workCalendar';
import { GrowingCalendar } from '@/features/catalogue/reference/components/GrowingCalendar';
import { useSignedInUser } from '@/shared/account/SessionProvider';
import { usePhoneLayout } from '@/shared/hooks/usePhoneLayout';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { usePageBackRegistry } from '@/shared/navigation/pageBackContext';
import { PageBackScope } from '@/shared/navigation/PageBackScope';
import { WorkspaceNav } from '@/shared/navigation/WorkspaceNav';
import { ThemeToggle } from '@/shared/theme/ThemeToggle';
import { BackButton } from '@/shared/ui/BackButton';
import { Button } from '@/shared/ui/Button';
import { EditorScreen } from '@/shared/ui/EditorScreen';
import { FieldScope } from '@/shared/ui/FieldScope';
import { PageHeader } from '@/shared/ui/PageHeader';
import { PageTitle } from '@/shared/ui/PageTitle';

import { CalendarSync } from './CalendarSync';
import { WorkCalendar } from './WorkCalendar';

type CalendarView = 'work' | 'seasonal';

export function CalendarPage({
  garden,
  backLabel,
  onBack,
  active,
  timeline,
}: {
  garden: SavedGarden;
  backLabel: string;
  onBack: () => void;
  active: boolean;
  timeline: TimelineWorkCalendar & { overlay?: ReactNode };
}) {
  const { t } = useI18n();
  const phone = usePhoneLayout();
  const [view, setView] = useState<CalendarView>('work'),
    [seasonalVisited, setSeasonalVisited] = useState(false);
  const [syncGardenId, setSyncGardenId] = useState<string>();
  const userId = useSignedInUser().id;
  const owner = garden.ownerId === userId;
  const [planRequest, setPlanRequest] = useState<{ title: string; revision: number }>();
  const { back: detailBack, register } = usePageBackRegistry();
  function changeView(next: CalendarView) {
    if (next === 'seasonal') setSeasonalVisited(true);
    setView(next);
  }
  const covered = !!timeline.overlay;
  // A detail of the seasonal view takes over Back while it is open.
  const back = (view === 'seasonal' && detailBack) || { label: backLabel, onClick: onBack };
  const views = (
    <nav aria-label={t('calendar.views')} className="grid w-full grid-cols-2 gap-2">
      <Button
        variant={view === 'work' ? 'primary' : 'secondary'}
        className={phone ? 'py-1!' : undefined}
        aria-pressed={view === 'work'}
        onClick={() => changeView('work')}
      >
        {t('calendar.work')}
      </Button>
      <Button
        variant={view === 'seasonal' ? 'primary' : 'secondary'}
        className={phone ? 'py-1!' : undefined}
        aria-pressed={view === 'seasonal'}
        onClick={() => changeView('seasonal')}
      >
        {t('calendar.seasonal')}
      </Button>
    </nav>
  );
  return (
    <>
      <div hidden={covered} inert={covered} className="h-full">
        <EditorScreen
          toolbar={null}
          header={
            <PageHeader
              back={<BackButton {...back} />}
              actions={
                <>
                  <ThemeToggle />
                  <WorkspaceNav />
                </>
              }
            >
              <PageTitle
                title={t('editor.calendar')}
                subtitle={
                  view === 'work'
                    ? `${garden.name} · ${t('calendar.work')}`
                    : `${garden.name} · ${garden.location?.displayName ?? t('calendar.setLocation')}`
                }
              />
            </PageHeader>
          }
        >
          <div data-page-scroll className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            <div className={phone ? 'phone-content space-y-6' : 'mx-auto max-w-5xl space-y-4 p-4 sm:p-6'}>
              {views}
              <FieldScope prefix={view === 'work' ? '' : 'hidden-work-'}>
                <div hidden={view !== 'work'} inert={view !== 'work'}>
                  <WorkCalendar
                    garden={garden}
                    userId={userId}
                    planRequest={planRequest}
                    visible={active && !covered && view === 'work'}
                    onOpenSync={owner ? () => setSyncGardenId(garden.id) : undefined}
                    timeline={timeline}
                  />
                </div>
              </FieldScope>
              <FieldScope prefix={view === 'seasonal' ? '' : 'hidden-seasonal-'}>
                <div hidden={view !== 'seasonal'} inert={view !== 'seasonal'}>
                  <PageBackScope
                    register={register}
                    enabled={active && !covered && view === 'seasonal'}
                    defaultLabel={t('calendar.backSeasonal')}
                  >
                    {seasonalVisited && (
                      <GrowingCalendar
                        garden={garden}
                        onPlan={(title) => {
                          setView('work');
                          setPlanRequest((previous) => ({ title, revision: (previous?.revision ?? 0) + 1 }));
                        }}
                      />
                    )}
                  </PageBackScope>
                </div>
              </FieldScope>
            </div>
          </div>
        </EditorScreen>
      </div>
      {active && owner && syncGardenId === garden.id && (
        <CalendarSync
          key={garden.id}
          gardenId={garden.id}
          gardenName={garden.name}
          onClose={() => setSyncGardenId(undefined)}
        />
      )}
      {timeline.overlay}
    </>
  );
}
