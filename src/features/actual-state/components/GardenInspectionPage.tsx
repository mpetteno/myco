import type { OpenItemNotes } from '@/domain/notes/noteModel';
import { wholeGarden } from '@/domain/notes/noteModel';
import {
  InspectionCommandsContext,
  InspectionShownContext,
  useInspectionCommands,
  useInspectionShown,
} from '@/features/actual-state/hooks/inspectionContext';
import { useInspectionPage } from '@/features/actual-state/hooks/useInspectionPage';
import type {
  InspectionCalendar,
  InspectionComposters,
  InspectionNavigation,
  InspectionRecords,
  InspectionScreen,
  InspectionSeedbed,
} from '@/features/actual-state/types/inspectionPage';
import type { GardenInspection } from '@/features/actual-state/utils/gardenInspection';
import { CanvasControl } from '@/features/layout-editor/camera/components/CanvasControl';
import { GardenSettingsPanel } from '@/features/layout-editor/garden/components/GardenSettingsPanel';
import { GardenSummaryPanel } from '@/features/layout-editor/garden/components/GardenSummaryPanel';
import { useToday } from '@/shared/hooks/useToday';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useScopedId } from '@/shared/ui/FieldScope';

import { ComposterEditor } from './ComposterEditor';
import { ComposterInspection } from './ComposterInspection';
import { InspectionMoreSheet } from './InspectionMoreSheet';
import { InspectionStage } from './InspectionStage';
import { InspectionToolbar } from './InspectionToolbar';

type Props = {
  inspection: GardenInspection;
  screen: InspectionScreen;
  navigation: InspectionNavigation;
  calendar: InspectionCalendar;
  seedbed: InspectionSeedbed;
  records: InspectionRecords;
  composters: InspectionComposters;
  onNotes?: OpenItemNotes;
};

/** Actual state: the garden, a bed or the seedbed as recorded on the inspected day. */
export function GardenInspectionPage(props: Props) {
  const { inspection, screen, navigation, calendar, records } = props;
  const { t } = useI18n();
  const today = useToday();
  const { shown, commands } = useInspectionPage(props);
  const { bed, settingsPending, panels, inspectedComposter } = shown;
  const { bedFocus } = navigation;
  const controls = {
    note: shown.openSidebarNote && <AddNoteControl />,
    composter: shown.saveComposters && <AddComposterControl />,
  };
  return (
    <InspectionShownContext value={shown}>
      <InspectionCommandsContext value={commands}>
        <section
          data-garden-page="inspect"
          className="flex h-full min-h-0 flex-col pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)]"
        >
          {screen.renderHeader({
            title: bed?.name ?? bedFocus?.name,
            subtitle: bed ? `${bed.widthCm} × ${bed.lengthCm} cm` : undefined,
            noteTarget: shown.noteTarget,
            bedId: bedFocus?.id,
            focusKey: bedFocus?.id,
            disabled: settingsPending || (!!bedFocus && screen.busy),
            back: bedFocus ? () => navigation.onBedFocus() : undefined,
          })}
          <span className="sr-only" aria-live="polite">
            {inspection.kind === 'planned'
              ? t('timeline.planned', { date: inspection.date })
              : t(inspection.date === today ? 'workspace.current' : 'workspace.past', { date: inspection.date })}
          </span>
          <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
            <div inert={settingsPending} className="flex min-h-0 min-w-0 flex-1 flex-col">
              <InspectionStage controls={controls} />
            </div>
            {shown.gardenSummaryOpen && (
              <GardenSummaryPanel
                garden={shown.document ?? emptyGarden(screen.garden)}
                bed={shown.selectedBed}
                afterCrops={records.plantStatistics?.(shown.selectedBed?.id)}
                onClose={commands.closePanel}
              />
            )}
            {shown.settingsOpen && (
              <GardenSettingsPanel
                settings={navigation.settings}
                saving={commands.settingsSave}
                onClose={commands.closePanel}
              />
            )}
            {shown.composterFormOpen && <ComposterEditor />}
            {inspectedComposter && <ComposterInspection composter={inspectedComposter} />}
            {calendar.panel}
          </div>
          {(!screen.phone || !shown.showingSeedbed) && <InspectionToolbar />}
          {panels.panel === 'more' && <InspectionMoreSheet />}
        </section>
      </InspectionCommandsContext>
    </InspectionShownContext>
  );
}

// A garden with no record yet: its name and size, and no beds.
function emptyGarden(garden: InspectionScreen['garden']) {
  return { ...garden, beds: [] };
}

// The sidebar button that starts a note on what is selected, or on the whole garden.
function AddNoteControl() {
  const { t } = useI18n();
  const shown = useInspectionShown();
  return (
    <CanvasControl
      icon="add-note"
      label={t('notes.add')}
      disabled={shown.props.screen.busy}
      onClick={() => shown.openSidebarNote?.(shown.noteTarget ?? wholeGarden, 'new')}
    />
  );
}

// The sidebar button that opens the panel adding a composter.
function AddComposterControl() {
  const { t } = useI18n();
  const buttonId = useScopedId('garden-add-composter-button');
  const panelId = useScopedId('garden-add-composter');
  const { addingComposter, props, settingsPending } = useInspectionShown();
  const { startComposter } = useInspectionCommands();
  return (
    <CanvasControl
      id={buttonId}
      icon="add-composter"
      label={t('composter.add')}
      aria-expanded={addingComposter}
      aria-controls={addingComposter ? panelId : undefined}
      disabled={props.screen.busy || settingsPending}
      onClick={startComposter}
    />
  );
}
