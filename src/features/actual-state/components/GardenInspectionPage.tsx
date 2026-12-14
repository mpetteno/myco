import type { OpenItemNotes } from '@/domain/notes/noteModel';
import { wholeGarden } from '@/domain/notes/noteModel';
import { dayKey } from '@/domain/records/gardenHistory';
import { useInspectionPage } from '@/features/actual-state/hooks/useInspectionPage';
import type { InspectionView } from '@/features/actual-state/hooks/useInspectionPage';
import type {
  InspectionCalendar,
  InspectionComposters,
  InspectionNavigation,
  InspectionRecords,
  InspectionScreen,
  InspectionSeedbed,
} from '@/features/actual-state/types/inspectionPage';
import type { GardenInspection } from '@/features/actual-state/utils/gardenInspection';
import { GardenSettingsPanel } from '@/features/garden-workspace/components/header/GardenSettingsPanel';
import { CanvasControl } from '@/features/layout-editor/camera/components/CanvasControl';
import { GardenSummaryPanel } from '@/features/layout-editor/garden/components/GardenSummaryPanel';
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
  const view = useInspectionPage(props);
  const { scene, settingsPending } = view;
  const { bed, panels, selectedComposter } = scene;
  const { bedFocus } = navigation;
  const controls = {
    note: scene.openSidebarNote && <AddNoteControl view={view} />,
    composter: scene.saveComposters && <AddComposterControl view={view} />,
  };
  return (
    <section
      data-garden-page="inspect"
      className="flex h-full min-h-0 flex-col pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)]"
    >
      {screen.renderHeader({
        title: bed?.name ?? bedFocus?.name,
        subtitle: bed ? `${bed.widthCm} × ${bed.lengthCm} cm` : undefined,
        noteTarget: scene.noteTarget,
        bedId: bedFocus?.id,
        focusKey: bedFocus?.id,
        disabled: settingsPending || (!!bedFocus && screen.busy),
        back: bedFocus ? () => navigation.onBedFocus() : undefined,
      })}
      <span data-inspection-kind={inspection.kind} className="sr-only" aria-live="polite">
        {inspection.kind === 'planned'
          ? t('timeline.planned', { date: inspection.date })
          : t(inspection.date === dayKey() ? 'workspace.current' : 'workspace.past', { date: inspection.date })}
      </span>
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <div inert={settingsPending} className="flex min-h-0 min-w-0 flex-1 flex-col">
          <InspectionStage view={view} controls={controls} />
        </div>
        {scene.gardenSummaryOpen && (
          <GardenSummaryPanel
            garden={scene.document ?? { ...screen.garden, beds: [] }}
            bed={scene.selectedBed}
            afterCrops={records.plantStatistics?.(scene.selectedBed?.id)}
            onClose={() => panels.setPanel(undefined)}
          />
        )}
        {scene.settingsOpen && (
          <GardenSettingsPanel
            settings={navigation.settings}
            onClose={() => panels.setPanel(undefined)}
            onPendingChange={view.setSettingsPending}
          />
        )}
        {scene.composterFormOpen && <ComposterEditor view={view} />}
        {(!screen.phone || screen.visible) &&
          !bedFocus &&
          !scene.showingSeedbed &&
          !scene.calendarOpen &&
          panels.panel === 'composter' &&
          selectedComposter && <ComposterInspection view={view} composter={selectedComposter} />}
        {calendar.panel}
      </div>
      {(!screen.phone || !scene.showingSeedbed) && <InspectionToolbar view={view} />}
      {panels.panel === 'more' && <InspectionMoreSheet view={view} />}
    </section>
  );
}

// The sidebar button that starts a note on what is selected, or on the whole garden.
function AddNoteControl({ view }: { view: InspectionView }) {
  const { t } = useI18n();
  const { scene } = view;
  return (
    <CanvasControl
      icon="add-note"
      label={t('notes.add')}
      disabled={view.props.screen.busy}
      onClick={() => scene.openSidebarNote?.(scene.noteTarget ?? wholeGarden, 'new')}
    />
  );
}

// The sidebar button that opens the panel adding a composter.
function AddComposterControl({ view }: { view: InspectionView }) {
  const { t } = useI18n();
  const buttonId = useScopedId('garden-add-composter-button');
  const panelId = useScopedId('garden-add-composter');
  const { addingComposter } = view.scene;
  return (
    <CanvasControl
      id={buttonId}
      icon="add-composter"
      label={t('composter.add')}
      aria-expanded={addingComposter}
      aria-controls={addingComposter ? panelId : undefined}
      disabled={view.props.screen.busy || view.settingsPending}
      onClick={view.composterActions.start}
    />
  );
}
