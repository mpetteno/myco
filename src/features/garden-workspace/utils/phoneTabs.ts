/* The tabs at the foot of the phone workspace, in the order they are shown, and what each one shows. */

import type { WorkEntry } from '@/domain/activities/workModel';
import type {
  PhoneActions,
  PhoneNotesScope,
  PhonePlace,
  PhoneStatus,
  PhoneTab,
} from '@/features/garden-workspace/types/phoneWorkspace';
import type { TranslationKey } from '@/shared/i18n/i18n';

export const phoneTabLabels = {
  recap: 'phone.recap',
  activities: 'phone.activities',
  notes: 'notes.title',
} as const satisfies Record<PhoneTab, TranslationKey>;

export const phoneTabs = Object.keys(phoneTabLabels) as readonly PhoneTab[];

/** The class of a page that scrolls between the phone's header and its tabs. */
export const phoneScrollClass = 'phone-page-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain';

/** Whether the work can be listed: it has been read, and a failed refresh left some to show. */
export function showsWork(status: PhoneStatus, entries: readonly WorkEntry[]): boolean {
  return status.workLoaded && (!status.workError || entries.length > 0);
}

/** What every notes screen on the phone is opened with. */
export function phoneNotesScope(place: PhonePlace, actions: PhoneActions): PhoneNotesScope {
  return {
    garden: {
      id: place.garden.id,
      name: place.name,
      targets: place.targets,
      locationsUnavailable: place.locationsUnavailable,
      onRetryLocations: actions.onRefresh,
    },
    onChooseGardens: actions.onChooseGarden,
  };
}
