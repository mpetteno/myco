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
      visible={screen.phoneVisible}
      active={props.active !== false}
      user={props.user}
      garden={screen.actualGarden}
      gardenName={screen.metadata.name}
      recordedDate={currentRecap || workError ? actualRecord?.date : undefined}
      recapLoading={!workLoaded || (!!currentEvent && !currentRecap && !actualReadError && !workError)}
      recapError={actualReadError}
      workLoaded={workLoaded}
      workError={workError}
      entries={screen.entries}
      seedbedEvents={screen.seedbedEvents}
      targets={screen.targets}
      plantStatistics={recapStatistics(screen.statistics, screen)}
      externalNoteRevision={screen.externalNoteRevision}
      locationsUnavailable={screen.locationsUnavailable}
      today={screen.today}
      refreshing={screen.refreshing}
      recordPending={screen.action?.surface === 'phone'}
      settings={screen.settings}
      onChooseGarden={screen.chooseGardens}
      onDrafts={() => screen.openDrafts()}
      onEditBed={screen.editPhoneBed}
      onCalendar={screen.openCalendarFromMenu}
      onRefresh={screen.refreshPhone}
      onMap={screen.openPhoneMap}
      onComposter={screen.openPhoneComposter}
      loadActivity={readPhoneActivity}
      onRecord={(value) => screen.handleSelection('done', value, 'phone')}
    />
  );
}
