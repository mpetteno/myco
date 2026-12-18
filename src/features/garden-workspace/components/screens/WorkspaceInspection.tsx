import type { ReactNode } from 'react';

import { GardenInspectionPage } from '@/features/actual-state/components/GardenInspectionPage';
import { renderWorkspaceHeader } from '@/features/garden-workspace/components/header/WorkspacePageHeader';
import { recapStatistics } from '@/features/garden-workspace/components/recapStatistics';
import type { WorkspaceScreen } from '@/features/garden-workspace/hooks/useWorkspaceController';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { FieldScope } from '@/shared/ui/FieldScope';

import { WorkspaceInspectionCalendar } from './WorkspaceInspectionCalendar';

type Props = { screen: WorkspaceScreen; form: ReactNode };

/** Actual state: the garden on the inspected day, with its calendar beside it. */
export function WorkspaceInspection({ screen, form }: Props) {
  const { t } = useI18n();
  const { phone, phoneInspection, inspectionVisible, workLoaded, workError, currentInspection, gardenView } = screen;
  const phoneScreen = phone && !!phoneInspection;
  return (
    <FieldScope prefix={inspectionVisible ? '' : 'hidden-inspection-'}>
      <div hidden={!inspectionVisible} inert={!inspectionVisible} className="min-h-0 flex-1">
        <GardenInspectionPage
          inspection={screen.inspection}
          screen={{
            renderHeader: renderWorkspaceHeader,
            view: gardenView,
            busy: screen.busy || screen.reading,
            loading: !workLoaded || screen.reading,
            phone: phoneScreen,
            visible: inspectionVisible,
            garden: screen.metadata,
          }}
          navigation={{
            bedFocus: screen.inspectionBed,
            onBedFocus: (bed) => screen.send({ type: 'bedFocused', bed }),
            onDrafts: () => screen.openDrafts(),
            settings: screen.settings,
            onAction: (kind, value) => {
              if (kind === 'revise') screen.send({ type: 'inspectionCalendarOpened' });
              screen.handleSelection(kind, value, 'inspection');
            },
          }}
          calendar={{
            panel: screen.inspectionCalendar && (!phone || inspectionVisible) && (
              <WorkspaceInspectionCalendar screen={screen} form={form} />
            ),
            reviewing: screen.inline === 'inspection',
            onToggle: screen.toggleInspectionCalendar,
            onClose: screen.closeInspectionCalendar,
          }}
          seedbed={{
            events: screen.seedbedEvents,
            error: screen.seedbedError,
            onRefresh: () => void screen.refresh({ updateInspection: false }),
            onSaveAdjustment: screen.saveSeedbedAdjustment,
          }}
          records={{
            currentLayoutId: screen.currentEvent?.id,
            onPlantOutcome:
              workLoaded && !workError && currentInspection
                ? (bedId, details) => screen.savePlantOutcome(currentInspection, bedId, details)
                : undefined,
            plantStatistics: recapStatistics(screen.inspectedStatistics, screen),
            onReloadPlants: () => void screen.refresh({ inspectCurrentLayout: true }),
          }}
          composters={{
            onSave: workLoaded && !workError ? screen.saveComposters : undefined,
            onRefresh: () => screen.refresh({ inspectCurrentLayout: true }),
            onNotes: (target, mode, origin) =>
              screen.openNotes(
                { target, startInForm: mode === 'create', backLabel: t('phone.backToComposter') },
                origin,
              ),
            directId: phone ? phoneInspection?.composterId : undefined,
            onCloseDirect: () => screen.send({ type: 'phoneInspectionClosed' }),
          }}
          onNotes={
            !workError || phoneScreen
              ? (target, mode, origin) =>
                  screen.openNotes(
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
      </div>
    </FieldScope>
  );
}
