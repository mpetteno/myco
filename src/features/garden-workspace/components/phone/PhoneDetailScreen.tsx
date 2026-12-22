import type { ReactNode } from 'react';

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
import { PageHeader } from '@/shared/ui/PageHeader';
import { PageTitle } from '@/shared/ui/PageTitle';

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
  // The React Compiler cannot compile this: it reads, while rendering, an object that holds a ref.
  'use no memo';
  const { t } = useI18n();
  const { bed, entry } = subject;
  const { recordPending } = status;
  return (
    <div
      hidden={!!navigation.noteView}
      inert={!!navigation.noteView}
      className={`${navigation.noteView ? 'hidden' : 'flex'} min-h-0 flex-1 flex-col pt-[env(safe-area-inset-top)]`}
    >
      <PageHeader
        back={
          <BackButton
            label={t(navigation.tab === 'activities' ? 'phone.backToActivities' : 'phone.backToRecap')}
            onClick={navigation.closeDetail}
            disabled={recordPending}
          />
        }
        actions={<HeaderMenu phoneMenu onChooseGardens={actions.onChooseGarden} disabled={recordPending} />}
      >
        <PageTitle ref={navigation.refs.detailHeading} title={bed?.name ?? entry?.title ?? t('phone.activities')} />
      </PageHeader>
      <div
        ref={navigation.refs.detailScroll}
        className={`${phoneScrollClass} pb-[max(1rem,env(safe-area-inset-bottom))]`}
      >
        <div className="phone-content space-y-6">
          {savedNotice}
          {bed && (
            <PhoneBedDetail
              bed={bed}
              garden={place.garden}
              renderPlantStatistics={work.renderPlantStatistics}
              onNotes={navigation.openNotes}
              onEditBed={() => {
                navigation.returnFocusTo();
                actions.onEditBed({ id: bed.id, name: bed.name });
              }}
              onMap={() => onMap('layout', bed.id)}
            />
          )}
          {!bed && entry && (
            <PhoneEntryDetail
              entry={entry}
              targets={place.notes.targets}
              work={work}
              recordPending={recordPending}
              onRecord={actions.onRecord}
              onNotes={navigation.openNotes}
            />
          )}
          {!bed && !entry && (
            <p role="status" className="text-sm">
              {t('workspace.noState')}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
