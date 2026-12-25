import type { ReactNode } from 'react';

import { GardenCalendar } from '@/features/actual-state/components/GardenCalendar';
import { VersionActions } from '@/features/actual-state/components/VersionActions';
import type { WorkspaceActualStateParts } from '@/features/garden-workspace/types/workspaceScreens';
import { actualStateCalendar } from '@/features/garden-workspace/utils/actualStateProps';

type Props = WorkspaceActualStateParts & { form: ReactNode };

/** The calendar beside Actual state: a day opens on the garden, an activity opens on its bed. */
export function WorkspaceActualStateCalendar({ model, shown, data, commands, form }: Props) {
  const calendar = actualStateCalendar({ model, shown, data, commands });
  return (
    <GardenCalendar
      source={calendar.source}
      status={calendar.status}
      navigation={calendar.navigation}
      panel={calendar.panel}
      selectionActions={
        <VersionActions
          shownState={model.shownState}
          variant="panel"
          busy={data.busy || data.reading}
          canEditLayout
          onAction={commands.act}
        />
      }
      form={shown.inlineDialogSurface === 'actualState' ? form : undefined}
    />
  );
}
