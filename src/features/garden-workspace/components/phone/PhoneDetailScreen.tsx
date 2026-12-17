import type { ReactNode } from 'react';

import type { PhoneNavigation } from '@/features/garden-workspace/hooks/usePhoneNavigation';
import type {
  PhoneActions,
  PhonePlace,
  PhoneStatus,
  PhoneWork,
} from '@/features/garden-workspace/types/phoneWorkspace';
import { detailSubject } from '@/features/garden-workspace/utils/phoneDetail';
import { phoneScrollClass } from '@/features/garden-workspace/utils/phoneTabs';
import { useI18n } from '@/shared/i18n/I18nProvider';
import type { GardenWorkspaceView } from '@/shared/navigation/address';
import { WorkspaceNav } from '@/shared/navigation/WorkspaceNav';
import { ThemeToggle } from '@/shared/theme/ThemeToggle';
import { BackButton } from '@/shared/ui/BackButton';
import { PageHeader } from '@/shared/ui/PageHeader';
import { PageTitle } from '@/shared/ui/PageTitle';

import { PhoneBedDetail } from './PhoneBedDetail';
import { PhoneEntryDetail } from './PhoneEntryDetail';

type Props = {
  nav: PhoneNavigation;
  place: PhonePlace;
  status: PhoneStatus;
  work: PhoneWork;
  actions: PhoneActions;
  savedNotice: ReactNode;
  onMap: (view: GardenWorkspaceView, bedId?: string) => void;
};

export function PhoneDetailScreen({ nav, place, status, work, actions, savedNotice, onMap }: Props) {
  // The React Compiler cannot compile this: it reads, while rendering, an object that holds a ref.
  'use no memo';
  const { t } = useI18n();
  const { bed, entry } = detailSubject(nav.detail, place.garden, work.entries);
  const { recordPending } = status;
  return (
    <div
      hidden={!!nav.noteView}
      inert={!!nav.noteView}
      className={`${nav.noteView ? 'hidden' : 'flex'} min-h-0 flex-1 flex-col pt-[env(safe-area-inset-top)]`}
    >
      <PageHeader
        back={
          <BackButton
            label={t(nav.tab === 'activities' ? 'phone.backToActivities' : 'phone.backToRecap')}
            onClick={nav.closeDetail}
            disabled={recordPending}
          />
        }
        actions={
          <>
            <ThemeToggle />
            <WorkspaceNav
              phoneMenu
              onChooseGardens={actions.onChooseGarden}
              onOpenCalendar={actions.onCalendar}
              disabled={recordPending}
            />
          </>
        }
      >
        <PageTitle ref={nav.refs.detailHeading} title={bed?.name ?? entry?.title ?? t('phone.activities')} />
      </PageHeader>
      <div ref={nav.refs.detailScroll} className={`${phoneScrollClass} pb-[max(1rem,env(safe-area-inset-bottom))]`}>
        <div className="phone-content space-y-6">
          {savedNotice}
          {bed && (
            <PhoneBedDetail
              bed={bed}
              garden={place.garden}
              plantStatistics={work.plantStatistics}
              onNotes={nav.openNotes}
              onEditBed={() => {
                nav.returnFocusTo();
                actions.onEditBed({ id: bed.id, name: bed.name });
              }}
              onMap={() => onMap('layout', bed.id)}
            />
          )}
          {!bed && entry && (
            <PhoneEntryDetail
              entry={entry}
              targets={place.targets}
              work={work}
              recordPending={recordPending}
              onRecord={actions.onRecord}
              onNotes={nav.openNotes}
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
