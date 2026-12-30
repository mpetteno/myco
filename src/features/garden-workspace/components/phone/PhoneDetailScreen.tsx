import type { ReactNode } from 'react';

import { DayPhotos } from '@/features/calendar/components/DayPhotos';
import type { PhoneNavigation } from '@/features/garden-workspace/hooks/usePhoneNavigation';
import type {
  PhoneActions,
  PhonePlace,
  PhoneStatus,
  PhoneWork,
} from '@/features/garden-workspace/types/phoneWorkspace';
import type { DetailSubject } from '@/features/garden-workspace/utils/phoneDetail';
import { phoneScrollClass } from '@/features/garden-workspace/utils/phoneTabs';
import { useI18n } from '@/shared/i18n/I18nProvider';
import type { GardenWorkspaceView } from '@/shared/navigation/address';
import { HeaderMenu } from '@/shared/navigation/HeaderMenu';
import { BackButton } from '@/shared/ui/BackButton';
import { Button } from '@/shared/ui/Button';
import { PageHeader } from '@/shared/ui/PageHeader';
import { PageTitle } from '@/shared/ui/PageTitle';
import { StatusText } from '@/shared/ui/StatusText';

import { PhoneBedDetail } from './PhoneBedDetail';
import { PhoneEntryDetail } from './PhoneEntryDetail';

type Props = {
  navigation: PhoneNavigation;
  /** The bed or activity the screen shows, when it still exists. */
  subject: DetailSubject;
  place: PhonePlace;
  status: PhoneStatus;
  work: PhoneWork;
  actions: PhoneActions;
  savedNotice: ReactNode;
  onMap: (view: GardenWorkspaceView, bedId?: string) => void;
};

export function PhoneDetailScreen({ navigation, subject, place, status, work, actions, savedNotice, onMap }: Props) {
  const { t } = useI18n();
  const { noteView, tab, closeDetail, openNotes, returnFocusTo } = navigation;
  const { detailHeading, detailScroll } = navigation.refs;
  const { bed, entry } = subject;
  const { recordPending } = status;
  return (
    <div
      hidden={!!noteView}
      inert={!!noteView}
      className={`${noteView ? 'hidden' : 'flex'} min-h-0 flex-1 flex-col pt-[env(safe-area-inset-top)]`}
    >
      <PageHeader
        back={
          <BackButton
            label={t(tab === 'activities' ? 'phone.backToActivities' : 'phone.backToRecap')}
            onClick={closeDetail}
            disabled={recordPending}
          />
        }
        actions={<HeaderMenu phoneMenu onChooseGardens={actions.onChooseGarden} disabled={recordPending} />}
      >
        <PageTitle ref={detailHeading} title={bed?.name ?? entry?.title ?? t('phone.activities')} />
      </PageHeader>
      <div ref={detailScroll} className={`${phoneScrollClass} pb-[max(1rem,env(safe-area-inset-bottom))]`}>
        <div className="phone-content space-y-6">
          {savedNotice}
          {bed && (
            <PhoneBedDetail
              bed={bed}
              garden={place.garden}
              work={work}
              onNotes={openNotes}
              onEditBed={() => {
                returnFocusTo();
                actions.onEditBed({ id: bed.id, name: bed.name });
              }}
              onRenameBed={actions.onRenameBed}
              onReload={actions.onRefresh}
              onMap={() => onMap('layout', bed.id)}
            />
          )}
          {bed && (
            <Button
              variant="secondary"
              disabled={!actions.onAdd || recordPending}
              onClick={() => actions.onAdd?.((added) => navigation.openDetail({ activityId: added.id }), bed.id)}
            >
              {t('planning.addActivity')}
            </Button>
          )}
          {/* The final photos of today's work on the bed, as the calendar of a computer shows them beside the bed. */}
          {bed && (
            <DayPhotos
              gardenId={place.garden.id}
              day={status.today}
              bedId={bed.id}
              entries={work.entries}
              disabled={recordPending}
            />
          )}
          {!bed && entry && (
            <PhoneEntryDetail
              entry={entry}
              targets={place.notes.targets}
              work={work}
              recordPending={recordPending}
              onRecord={actions.onRecord}
              onUndo={actions.onUndo}
              onDelete={actions.onDelete}
              onNotes={openNotes}
            />
          )}
          {!bed && !entry && <StatusText>{t('phone.gone')}</StatusText>}
        </div>
      </div>
    </div>
  );
}
