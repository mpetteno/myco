import { recapStatistics } from '@/features/garden-workspace/components/recapStatistics';
import type { WorkspaceScreen } from '@/features/garden-workspace/hooks/useWorkspaceController';
import { readPhoneActivity } from '@/features/garden-workspace/utils/workspaceReads';

import { PhoneGardenWorkspace } from './PhoneGardenWorkspace';

type Props = { screen: WorkspaceScreen };

/** The recap of the garden that a phone opens on. */
export function WorkspacePhoneRecap({ screen }: Props) {
  const { props, actualRecord, currentRecap, currentEvent, workLoaded, workError, actualReadError } = screen;
  return (
    <PhoneGardenWorkspace
      display={{ visible: screen.phoneVisible, active: props.active !== false }}
      user={props.user}
      place={{
        garden: screen.actualGarden,
        name: screen.metadata.name,
        recordedDate: currentRecap || workError ? actualRecord?.date : undefined,
        settings: screen.settings,
        targets: screen.targets,
        locationsUnavailable: screen.locationsUnavailable,
      }}
      status={{
        recapLoading: !workLoaded || (!!currentEvent && !currentRecap && !actualReadError && !workError),
        recapError: actualReadError,
        workLoaded,
        workError,
        refreshing: screen.refreshing,
        recordPending: screen.action?.surface === 'phone',
        today: screen.today,
      }}
      work={{
        entries: screen.entries,
        seedbedEvents: screen.seedbedEvents,
        plantStatistics: recapStatistics(screen.statistics, screen),
        externalNoteRevision: screen.externalNoteRevision,
        loadActivity: readPhoneActivity,
      }}
      actions={{
        onChooseGarden: screen.chooseGardens,
        onDrafts: () => screen.openDrafts(),
        onEditBed: screen.editPhoneBed,
        onCalendar: screen.openCalendarFromMenu,
        onRefresh: screen.refreshPhone,
        onMap: screen.openPhoneMap,
        onComposter: screen.openPhoneComposter,
        onRecord: (value) => screen.handleSelection('done', value, 'phone'),
      }}
    />
  );
}
