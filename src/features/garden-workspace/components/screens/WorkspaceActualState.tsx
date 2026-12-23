import type { ReactNode } from 'react';

import { ActualStatePage } from '@/features/actual-state/components/ActualStatePage';
import { WorkspacePageHeader } from '@/features/garden-workspace/components/header/WorkspacePageHeader';
import { renderPlantStatistics } from '@/features/garden-workspace/components/renderPlantStatistics';
import type { HeaderPage } from '@/features/garden-workspace/types/workspaceHeader';
import type { WorkspaceActualStateParts } from '@/features/garden-workspace/types/workspaceScreens';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { KeptScreen } from '@/shared/ui/KeptScreen';

import { WorkspaceActualStateCalendar } from './WorkspaceActualStateCalendar';

type Props = WorkspaceActualStateParts & { header: HeaderPage; form: ReactNode };

/** Actual state: the garden on the day shown, with its calendar beside it. */
export function WorkspaceActualState({ model, shown, data, commands, header, form }: Props) {
  const { t } = useI18n();
  const { phoneFocus, gardenView } = model;
  const { phoneLayout, actualStateVisible } = shown;
  const { workLoaded, workError, latestRecordShown } = data;
  const phoneScreen = phoneLayout && !!phoneFocus;
  return (
    <KeptScreen shown={actualStateVisible} prefix="hidden-actual-state-" className="min-h-0 flex-1">
      <ActualStatePage
        shownState={model.shownState}
        screen={{
          renderHeader: (context) => <WorkspacePageHeader page={header} context={context} />,
          view: gardenView,
          busy: data.busy || data.reading,
          loading: !workLoaded || data.reading,
          phoneLayout: phoneScreen,
          visible: actualStateVisible,
          garden: data.garden,
        }}
        navigation={{
          bedFocus: model.focusedBed,
          onBedFocus: commands.focusBed,
          onDrafts: commands.openDrafts,
          settings: commands.settings,
          onAction: commands.act,
        }}
        calendar={{
          panel: model.actualStateCalendar && (!phoneLayout || actualStateVisible) && (
            <WorkspaceActualStateCalendar model={model} shown={shown} data={data} commands={commands} form={form} />
          ),
          reviewing: shown.inlineDialogSurface === 'actualState',
          onToggle: commands.toggleCalendar,
          onClose: commands.closeCalendar,
        }}
        seedbed={{
          events: data.seedbedEvents,
          loadFailed: data.seedbedError,
          onRefresh: commands.refreshWork,
          onSaveAdjustment: commands.saveSeedbedAdjustment,
        }}
        records={{
          currentLayout: data.currentRecord ?? undefined,
          onPlantOutcome:
            workLoaded && !workError && latestRecordShown
              ? (bedId, details) => commands.savePlantOutcome(latestRecordShown, bedId, details)
              : undefined,
          renderPlantStatistics: renderPlantStatistics(data.statistics),
          onReloadPlants: () => void commands.refreshToday(),
        }}
        composters={{
          onSave: workLoaded && !workError ? commands.saveComposters : undefined,
          onRefresh: commands.refreshToday,
          onNotes: (target, mode, origin) =>
            commands.openNotes(
              { target, startInForm: mode === 'create', backLabel: t('phone.backToComposter') },
              origin,
            ),
          directId: phoneLayout ? phoneFocus?.composterId : undefined,
          onCloseDirect: commands.closeDirectComposter,
        }}
        onNotes={
          !workError || phoneScreen
            ? (target, mode, origin) =>
                commands.openNotes(
                  {
                    target,
                    startInForm: mode === 'new',
                    backLabel: phoneScreen && gardenView === 'seedbed' ? t('phone.backToSeedbed') : undefined,
                  },
                  origin,
                )
            : undefined
        }
      />
    </KeptScreen>
  );
}
