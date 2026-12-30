import { useState } from 'react';
import type { ReactNode } from 'react';

import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import type { CareGarden } from '@/features/calendar/types/careDue';
import type { CalendarHost } from '@/features/calendar/types/workCalendar';
import { SeasonalGuidance } from '@/features/catalogue/seasonal-guidance/components/SeasonalGuidance';
import { useSignedInUser } from '@/shared/account/SessionProvider';
import { usePhoneLayout } from '@/shared/hooks/usePhoneLayout';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useBackStep } from '@/shared/navigation/AddressProvider';
import { backLevels } from '@/shared/navigation/backSteps';
import { HeaderMenu } from '@/shared/navigation/HeaderMenu';
import { usePageBackRegistry } from '@/shared/navigation/pageBackContext';
import { PageBackScope } from '@/shared/navigation/PageBackScope';
import { BackButton } from '@/shared/ui/BackButton';
import { Button } from '@/shared/ui/Button';
import { EditorScreen } from '@/shared/ui/EditorScreen';
import { KeptScreen } from '@/shared/ui/KeptScreen';
import { PageHeader } from '@/shared/ui/PageHeader';
import { PageTitle } from '@/shared/ui/PageTitle';

import { CalendarSync } from './CalendarSync';
import { WorkCalendar } from './WorkCalendar';

const calendarViews = ['work', 'seasonal'] as const;
type CalendarView = (typeof calendarViews)[number];

export function CalendarPage({
  garden,
  care,
  backLabel,
  onBack,
  active,
  host,
}: {
  garden: SavedGarden;
  /** What the care to do of the garden is worked out from. */
  care: CareGarden;
  backLabel: string;
  onBack: () => void;
  active: boolean;
  host: CalendarHost & { overlay?: ReactNode };
}) {
  const { t } = useI18n();
  const phoneLayout = usePhoneLayout();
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
  const covered = !!host.overlay;
  // A detail of the seasonal view takes over Back while it is open.
  const back = (view === 'seasonal' && detailBack) || { label: backLabel, onClick: onBack };
  useBackStep(backLevels.detail, active && !covered && view === 'seasonal' ? detailBack : undefined);
  const views = (
    <nav aria-label={t('calendar.views')} className="grid w-full grid-cols-2 gap-2">
      <Button
        variant={view === 'work' ? 'primary' : 'secondary'}
        className={phoneLayout ? 'py-1!' : undefined}
        aria-pressed={view === 'work'}
        onClick={() => changeView('work')}
      >
        {t('calendar.activities')}
      </Button>
      <Button
        variant={view === 'seasonal' ? 'primary' : 'secondary'}
        className={phoneLayout ? 'py-1!' : undefined}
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
            <PageHeader back={<BackButton {...back} />} actions={<HeaderMenu helpTopic="calendar" />}>
              <PageTitle
                title={t('editor.calendar')}
                subtitle={
                  view === 'work'
                    ? `${garden.name} · ${t('calendar.activities')}`
                    : `${garden.name} · ${garden.location?.displayName ?? t('calendar.setLocation')}`
                }
              />
            </PageHeader>
          }
        >
          <div data-page-scroll className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            <div className={phoneLayout ? 'phone-content space-y-6' : 'mx-auto max-w-5xl space-y-4 p-4 sm:p-6'}>
              {views}
              <KeptScreen shown={view === 'work'} prefix="hidden-work-">
                <WorkCalendar
                  garden={garden}
                  care={care}
                  planRequest={planRequest}
                  visible={active && !covered && view === 'work'}
                  onOpenSync={owner ? () => setSyncGardenId(garden.id) : undefined}
                  host={host}
                />
              </KeptScreen>
              <KeptScreen shown={view === 'seasonal'} prefix="hidden-seasonal-">
                <PageBackScope
                  register={register}
                  enabled={active && !covered && view === 'seasonal'}
                  defaultLabel={t('calendar.backSeasonal')}
                >
                  {seasonalVisited && (
                    <SeasonalGuidance
                      garden={garden}
                      onPlan={(title) => {
                        setView('work');
                        setPlanRequest((previous) => ({ title, revision: (previous?.revision ?? 0) + 1 }));
                      }}
                    />
                  )}
                </PageBackScope>
              </KeptScreen>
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
      {host.overlay}
    </>
  );
}
