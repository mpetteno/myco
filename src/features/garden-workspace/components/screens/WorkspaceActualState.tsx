import type { ReactNode } from 'react';

import { ActualStatePage } from '@/features/actual-state/components/ActualStatePage';
import { WorkspacePageHeader } from '@/features/garden-workspace/components/header/WorkspacePageHeader';
import { renderAreaCare } from '@/features/garden-workspace/components/renderAreaCare';
import { renderPlantStatistics } from '@/features/garden-workspace/components/renderPlantStatistics';
import type { HeaderPage } from '@/features/garden-workspace/types/workspaceHeader';
import type { WorkspaceActualStateParts } from '@/features/garden-workspace/types/workspaceScreens';
import { actualStatePage } from '@/features/garden-workspace/utils/actualStateProps';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { KeptScreen } from '@/shared/ui/KeptScreen';

import { WorkspaceActualStateCalendar } from './WorkspaceActualStateCalendar';

type Props = WorkspaceActualStateParts & { header: HeaderPage; form: ReactNode };

/** Actual state: the garden on the day shown, with its calendar beside it. */
export function WorkspaceActualState({ model, shown, data, commands, header, form }: Props) {
  const { t } = useI18n();
  const { phoneLayout, actualStateVisible } = shown;
  const page = actualStatePage(
    { model, shown, data, commands },
    {
      renderHeader: (context) => <WorkspacePageHeader page={header} context={context} />,
      calendarPanel: model.actualStateCalendar && (!phoneLayout || actualStateVisible) && (
        <WorkspaceActualStateCalendar model={model} shown={shown} data={data} commands={commands} form={form} />
      ),
      renderPlantStatistics: renderPlantStatistics(data.statistics),
      // Care is asked of the garden as it stands now, so of no earlier state.
      renderAreaCare: renderAreaCare(data.latestRecordShown && data.care),
      t,
    },
  );
  return (
    <KeptScreen shown={actualStateVisible} prefix="hidden-actual-state-" className="min-h-0 flex-1">
      <ActualStatePage
        shownState={page.shownState}
        screen={page.screen}
        navigation={page.navigation}
        calendar={page.calendar}
        seedbed={page.seedbed}
        records={page.records}
        composters={page.composters}
        onNotes={page.onNotes}
      />
    </KeptScreen>
  );
}
