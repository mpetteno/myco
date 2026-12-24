import { wholeGarden } from '@/domain/notes/notes';
import {
  ActualStateCommandsContext,
  ActualStateShownContext,
  useActualStateCommands,
  useActualStateShown,
} from '@/features/actual-state/hooks/actualStateContext';
import { useActualStatePage } from '@/features/actual-state/hooks/useActualStatePage';
import type {
  ActualStateCalendar,
  ActualStateComposters,
  ActualStateNavigation,
  ActualStateRecords,
  ActualStateScreen,
  ActualStateSeedbed,
  OpenItemNotes,
} from '@/features/actual-state/types/actualStatePage';
import type { ShownState } from '@/features/actual-state/utils/shownState';
import { CanvasControl } from '@/features/canvas/components/CanvasControl';
import { GardenSettingsPanel } from '@/features/layout-editor/garden/components/GardenSettingsPanel';
import { GardenSummaryPanel } from '@/features/layout-editor/garden/components/GardenSummaryPanel';
import { useToday } from '@/shared/hooks/useToday';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useScopedId } from '@/shared/ui/FieldScope';
import { formatDay } from '@/shared/units/days';
import { formatSize } from '@/shared/units/length';

import { ActualStateMoreSheet } from './ActualStateMoreSheet';
import { ActualStateStage } from './ActualStateStage';
import { ActualStateToolbar } from './ActualStateToolbar';
import { ComposterEditor } from './ComposterEditor';
import { ShownComposter } from './ShownComposter';

type Props = {
  shownState: ShownState;
  screen: ActualStateScreen;
  navigation: ActualStateNavigation;
  calendar: ActualStateCalendar;
  seedbed: ActualStateSeedbed;
  records: ActualStateRecords;
  composters: ActualStateComposters;
  onNotes?: OpenItemNotes;
};

/** Actual state: the garden, a bed or the seedbed as recorded on the day shown. */
export function ActualStatePage(props: Props) {
  const { shownState, screen, navigation, calendar, records } = props;
  const { t, locale } = useI18n();
  const today = useToday();
  const shownDay = formatDay(shownState.date, locale);
  const { shown, commands, formPanels } = useActualStatePage(props);
  const { bed, settingsPending, panels, shownComposter } = shown;
  const { bedFocus } = navigation;
  const controls = {
    note: shown.openSidebarNote && <AddNoteControl />,
    composter: shown.saveComposters && <AddComposterControl />,
  };
  return (
    <ActualStateShownContext value={shown}>
      <ActualStateCommandsContext value={commands}>
        <section
          aria-label={t('workspace.actualState')}
          className="flex h-full min-h-0 flex-col pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)]"
        >
          {screen.renderHeader({
            title: bed?.name ?? bedFocus?.name,
            subtitle: bed ? formatSize(bed, locale) : undefined,
            noteTarget: shown.noteTarget,
            bedId: bedFocus?.id,
            focusKey: bedFocus?.id,
            disabled: settingsPending || (!!bedFocus && screen.busy),
            back: bedFocus ? () => navigation.onBedFocus() : undefined,
          })}
          <span className="sr-only" aria-live="polite">
            {shownState.kind === 'planned'
              ? t('activity.plannedOn', { date: shownDay })
              : t(shownState.date === today ? 'workspace.current' : 'workspace.past', { date: shownDay })}
          </span>
          <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
            <div inert={settingsPending} className="flex min-h-0 min-w-0 flex-1 flex-col">
              <ActualStateStage controls={controls} />
            </div>
            {shown.gardenSummaryOpen && (
              <GardenSummaryPanel
                garden={shown.scene ?? emptyGarden(screen.garden)}
                bed={shown.selectedBed}
                afterCrops={records.renderPlantStatistics?.(shown.selectedBed?.id)}
                onClose={commands.closePanel}
              />
            )}
            <div ref={formPanels} className="contents">
              {shown.settingsOpen && (
                <GardenSettingsPanel
                  settings={navigation.settings}
                  saving={commands.settingsSave}
                  onClose={commands.closePanel}
                />
              )}
              {shown.composterFormOpen && <ComposterEditor />}
            </div>
            {shownComposter && <ShownComposter composter={shownComposter} />}
            {calendar.panel}
          </div>
          {(!screen.phoneLayout || !shown.showingSeedbed) && <ActualStateToolbar />}
          {panels.panel === 'more' && <ActualStateMoreSheet />}
        </section>
      </ActualStateCommandsContext>
    </ActualStateShownContext>
  );
}

// A garden with no record yet: its name and size, and no beds.
function emptyGarden(garden: ActualStateScreen['garden']) {
  return { ...garden, beds: [] };
}

// The sidebar button that starts a note on what is selected, or on the whole garden.
function AddNoteControl() {
  const { t } = useI18n();
  const shown = useActualStateShown();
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
  const { addingComposter, props, settingsPending } = useActualStateShown();
  const { startComposter } = useActualStateCommands();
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
