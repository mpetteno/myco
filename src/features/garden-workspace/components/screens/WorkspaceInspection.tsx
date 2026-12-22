import type { ReactNode } from 'react';

import { GardenInspectionPage } from '@/features/actual-state/components/GardenInspectionPage';
import { WorkspacePageHeader } from '@/features/garden-workspace/components/header/WorkspacePageHeader';
import { renderPlantStatistics } from '@/features/garden-workspace/components/renderPlantStatistics';
import type { HeaderPage } from '@/features/garden-workspace/types/workspaceHeader';
import type { InspectionScreen } from '@/features/garden-workspace/types/workspaceScreens';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { KeptScreen } from '@/shared/ui/KeptScreen';

import { WorkspaceInspectionCalendar } from './WorkspaceInspectionCalendar';

type Props = InspectionScreen & { header: HeaderPage; form: ReactNode };

/** Actual state: the garden on the inspected day, with its calendar beside it. */
export function WorkspaceInspection({ model, shown, data, commands, header, form }: Props) {
  const { t } = useI18n();
  const { phoneInspection, gardenView } = model;
  const { phone, inspectionVisible } = shown;
  const { workLoaded, workError, currentInspection } = data;
  const phoneScreen = phone && !!phoneInspection;
  return (
    <KeptScreen shown={inspectionVisible} prefix="hidden-inspection-" className="min-h-0 flex-1">
      <GardenInspectionPage
        inspection={model.inspection}
        screen={{
          renderHeader: (context) => <WorkspacePageHeader page={header} context={context} />,
          view: gardenView,
          busy: data.busy || data.reading,
          loading: !workLoaded || data.reading,
          phone: phoneScreen,
          visible: inspectionVisible,
          garden: data.garden,
        }}
        navigation={{
          bedFocus: model.inspectionBed,
          onBedFocus: commands.focusBed,
          onDrafts: commands.openDrafts,
          settings: commands.settings,
          onAction: commands.act,
        }}
        calendar={{
          panel: model.inspectionCalendar && (!phone || inspectionVisible) && (
            <WorkspaceInspectionCalendar model={model} shown={shown} data={data} commands={commands} form={form} />
          ),
          reviewing: shown.inline === 'inspection',
          onToggle: commands.toggleCalendar,
          onClose: commands.closeCalendar,
        }}
        seedbed={{
          events: data.seedbedEvents,
          error: data.seedbedError,
          onRefresh: commands.refreshWork,
          onSaveAdjustment: commands.saveSeedbedAdjustment,
        }}
        records={{
          currentLayout: data.currentRecord ?? undefined,
          onPlantOutcome:
            workLoaded && !workError && currentInspection
              ? (bedId, details) => commands.savePlantOutcome(currentInspection, bedId, details)
              : undefined,
          plantStatistics: renderPlantStatistics(data.statistics),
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
          directId: phone ? phoneInspection?.composterId : undefined,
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
