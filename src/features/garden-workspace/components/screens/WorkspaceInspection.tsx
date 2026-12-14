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
          renderHeader={renderWorkspaceHeader}
          inspection={screen.inspection}
          view={gardenView}
          busy={screen.busy || screen.reading}
          loading={!workLoaded || screen.reading}
          phone={phoneScreen}
          visible={inspectionVisible}
          directComposterId={phone ? phoneInspection?.composterId : undefined}
          onCloseDirectComposter={() => screen.setPhoneInspection(undefined)}
          bedFocus={screen.inspectionBed}
          onBedFocus={screen.setInspectionBed}
          onDrafts={() => screen.openDrafts()}
          settings={screen.settings}
          seedbedEvents={screen.seedbedEvents}
          seedbedError={screen.seedbedError}
          onRefreshSeedbed={() => void screen.refresh({ updateInspection: false })}
          onSaveSeedbedAdjustment={screen.saveSeedbedAdjustment}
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
          onComposterNotes={(target, mode, origin) =>
            screen.openNotes({ target, startInForm: mode === 'create', backLabel: t('phone.backToComposter') }, origin)
          }
          currentLayoutId={screen.currentEvent?.id}
          onRefreshComposters={() => screen.refresh({ inspectCurrentLayout: true })}
          plantStatistics={recapStatistics(screen.inspectedStatistics, screen)}
          onPlantOutcome={
            workLoaded && !workError && currentInspection
              ? (bedId, details) => screen.savePlantOutcome(currentInspection, bedId, details)
              : undefined
          }
          onReloadPlants={() => void screen.refresh({ inspectCurrentLayout: true })}
          garden={screen.metadata}
          onSaveComposters={workLoaded && !workError ? screen.saveComposters : undefined}
          onAction={(kind, value) => {
            if (kind === 'revise') screen.setInspectionCalendar(true);
            screen.handleSelection(kind, value, 'inspection');
          }}
          onCalendar={screen.toggleInspectionCalendar}
          onCloseCalendar={screen.closeInspectionCalendar}
          calendarReviewing={screen.inline === 'inspection'}
          calendar={
            screen.inspectionCalendar &&
            (!phone || inspectionVisible) && <WorkspaceInspectionCalendar screen={screen} form={form} />
          }
        />
      </div>
    </FieldScope>
  );
}
