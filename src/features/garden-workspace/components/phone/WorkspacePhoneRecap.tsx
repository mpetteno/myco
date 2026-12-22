import { renderPlantStatistics } from '@/features/garden-workspace/components/renderPlantStatistics';
import type { PhoneRecapScreen } from '@/features/garden-workspace/types/workspaceScreens';
import { readPhoneActivity } from '@/features/garden-workspace/utils/workspaceReads';

import { PhoneGardenWorkspace } from './PhoneGardenWorkspace';

/** The recap of the garden that a phone opens on. */
export function WorkspacePhoneRecap({ shown, data, commands }: PhoneRecapScreen) {
  const work = {
    ...data.work,
    renderPlantStatistics: renderPlantStatistics(data.statistics),
    loadActivity: readPhoneActivity,
  };
  const display = { visible: shown.phoneVisible, active: shown.active };
  return (
    <PhoneGardenWorkspace display={display} place={data.place} status={data.status} work={work} actions={commands} />
  );
}
