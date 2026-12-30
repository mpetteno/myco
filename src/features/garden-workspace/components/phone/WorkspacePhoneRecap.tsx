import { renderAreaCare } from '@/features/garden-workspace/components/renderAreaCare';
import { renderPlantStatistics } from '@/features/garden-workspace/components/renderPlantStatistics';
import type { PhoneRecapScreen } from '@/features/garden-workspace/types/workspaceScreens';
import { readPhoneActivity } from '@/features/garden-workspace/utils/workspaceReads';
import { useDrawnInTurns } from '@/features/records/hooks/useDrawnInTurns';

import { PhoneGardenWorkspace } from './PhoneGardenWorkspace';

/** The recap of the garden that a phone opens on. */
export function WorkspacePhoneRecap({ shown, data, commands }: PhoneRecapScreen) {
  const recorded = data.place.garden;
  // The recap and the bed's screen only draw the garden: with the turns the drafts plant its areas in.
  const garden = useDrawnInTurns(recorded, { gardenId: recorded.id, visible: shown.phoneVisible }) ?? recorded;
  const place = { ...data.place, garden };
  const work = {
    ...data.work,
    renderPlantStatistics: renderPlantStatistics(data.statistics),
    renderAreaCare: renderAreaCare(data.work.care),
    loadActivity: readPhoneActivity,
  };
  const display = { visible: shown.phoneVisible, active: shown.active };
  return <PhoneGardenWorkspace display={display} place={place} status={data.status} work={work} actions={commands} />;
}
