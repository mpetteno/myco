/*
 * The Actual state page in one render: its panels, held by one reducer, everything it shows,
 * derived from its props and those panels, and its commands. The panels start afresh when
 * another record, kind of state, day or view is shown (a refresh of the same one keeps
 * them), and the bed's tool when another bed, area or day is; a composter opened from the phone
 * recap opens again. The page puts both values in context for its parts (actualStateContext.ts).
 */

import { useReducer } from 'react';
import type { RefObject } from 'react';

import { bedNoteTarget, wholeSeedbed } from '@/domain/notes/notes';
import type { NoteTarget } from '@/domain/notes/notes';
import { remainingInSeedbed } from '@/domain/seedbed/recordedSeedbed';
import type { ActualStateProps, ActualStateShown } from '@/features/actual-state/types/actualStatePage';
import { actualStateAccess } from '@/features/actual-state/utils/actualStateAccess';
import { actualStateCommands } from '@/features/actual-state/utils/actualStateCommands';
import type { ActualStateCommands } from '@/features/actual-state/utils/actualStateCommands';
import { actualStateFocus } from '@/features/actual-state/utils/actualStateFocus';
import { actualStatePanelsReducer, actualStatePanelsStart } from '@/features/actual-state/utils/actualStatePanels';
import type { ActualStatePanels } from '@/features/actual-state/utils/actualStatePanels';
import { shownScene } from '@/features/actual-state/utils/shownState';
import { useCameraHandle } from '@/features/canvas/hooks/useCameraControls';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { useSettingsSave } from '@/features/layout-editor/garden/hooks/useSettingsSave';
import { useChanged } from '@/shared/hooks/useChanged';
import { useToday } from '@/shared/hooks/useToday';
import { useWideLayout } from '@/shared/hooks/useWideLayout';
import { useFormsLeave } from '@/shared/navigation/workspaceNavigationContext';

/** The page in one render: what it shows and what it does. */
export type ActualStatePageState = {
  readonly shown: ActualStateShown;
  readonly commands: ActualStateCommands;
  /** The element around the panels that hold a form. */
  readonly formPanels: RefObject<HTMLDivElement | null>;
};

/** Holds the page's panels and builds what it shows and does from its props. */
export function useActualStatePage(props: ActualStateProps): ActualStatePageState {
  const { shownState, screen, navigation, calendar, seedbed, records, composters } = props;
  const display = useCatalogueText();
  const today = useToday();
  const wide = useWideLayout();
  const [panels, send] = useReducer(actualStatePanelsReducer, composters.directId, actualStatePanelsStart);
  const camera = useCameraHandle();
  const { forms: formPanels, leaveForms: leavePanel } = useFormsLeave<HTMLDivElement>();
  const scene = shownScene(shownState);
  const calendarOpen = !!calendar.panel;
  const focus = actualStateFocus(shownState, {
    bedFocus: navigation.bedFocus,
    calendarOpen,
    seedbedEvents: seedbed.events,
    today,
  });
  // A composter just saved is said with the record it was saved in, not each time that record is shown again.
  const recorded = shownState.kind === 'recorded' ? shownState : undefined;
  const newRecord = useChanged([recorded?.record.id]);
  // The record key has no date, and a refresh builds a new shown state for the same record: the
  // panels start afresh on what is shown, not on the object.
  if (useChanged([focus.key, shownState.kind, shownState.date, screen.view, composters.directId]))
    send({
      type: 'shownStateChanged',
      directComposterId: composters.directId,
      savedComposterId: newRecord ? recorded?.savedComposterId : undefined,
    });
  if (useChanged([focus.bedKey])) send({ type: 'bedChanged' });
  const showingSeedbed = screen.view === 'seedbed';
  const bed = scene?.beds.find((value) => value.id === navigation.bedFocus?.id);
  const selectedBed = scene?.beds.find((value) => value.id === panels.selected);
  const selectedComposter = scene?.composters?.find((composter) => composter.id === panels.selected);
  const access = actualStateAccess(shownState, {
    ...records,
    today,
    loading: screen.loading,
    inBed: !!navigation.bedFocus,
    showingSeedbed,
    calendarOpen,
    calendarReviewing: calendar.reviewing,
    seedbedError: seedbed.loadFailed,
    onSaveComposters: composters.onSave,
    onNotes: props.onNotes,
  });
  const tool = bedTool(panels, focus);
  const editingComposter = panels.panel === 'edit-composter' ? selectedComposter : undefined;
  const addingComposter = panels.panel === 'add-composter';
  const currentCrop =
    showingSeedbed && panels.seedbedCrop && shownState.date === today
      ? remainingInSeedbed(seedbed.events ?? [], shownState.date).find((group) => group.key === panels.seedbedCrop)
      : undefined;
  const inGarden = !navigation.bedFocus && !calendarOpen;
  const settingsOpen = inGarden && panels.panel === 'settings';
  const settingsSave = useSettingsSave({
    settings: navigation.settings,
    open: settingsOpen,
    onClose: () => send({ type: 'panelClosed' }),
  });
  const shown: ActualStateShown = {
    ...focus,
    ...access,
    props,
    scene,
    showingSeedbed,
    calendarOpen,
    bed,
    selectedBed,
    selectedComposter,
    editingComposter,
    addingComposter,
    composterFormOpen: !!access.saveComposters && (addingComposter || !!editingComposter),
    shownComposter:
      (!screen.phoneLayout || screen.visible) && inGarden && !showingSeedbed && panels.panel === 'composter'
        ? selectedComposter
        : undefined,
    noteTarget: currentCrop
      ? { kind: 'seedbed_crop', id: currentCrop.key, label: display.crop(currentCrop.crop) }
      : noteTarget({ showingSeedbed, showsToday: access.showsToday, bed, selectedBed, selectedComposter }, tool),
    panels,
    bedTool: tool.tool,
    bedControlsOpen: tool.open,
    summaryActive: !!bed && !calendarOpen && tool.tool === 'summary' && (tool.open ?? wide),
    gardenSummaryOpen:
      inGarden && !showingSeedbed && (!!scene || !!records.renderPlantStatistics) && panels.panel === 'summary',
    settingsOpen,
    settingsPending: settingsSave.pending,
  };
  return { shown, commands: actualStateCommands(shown, send, { settingsSave, camera, leavePanel }), formPanels };
}

// The tool of the bed in focus: the one chosen for it, else its area when an outcome is reviewed,
// else its summary; and the area a note on it is about.
function bedTool(
  panels: ActualStatePanels,
  { bedKey, reviewingOutcome }: Pick<ActualStateShown, 'bedKey' | 'reviewingOutcome'>,
) {
  const chosen = panels.bedTool?.key === bedKey ? panels.bedTool : undefined;
  return {
    tool: chosen?.tool ?? (reviewingOutcome ? ('area' as const) : ('summary' as const)),
    open: chosen?.open ?? (reviewingOutcome ? true : undefined),
    noteArea: panels.noteArea?.key === bedKey ? panels.noteArea.target : undefined,
  };
}

// What a new note is about: the seedbed, the bed or its picked area, or the selected composter or bed.
function noteTarget(
  shown: Pick<ActualStateShown, 'showingSeedbed' | 'showsToday' | 'bed' | 'selectedBed' | 'selectedComposter'>,
  { noteArea }: { noteArea: NoteTarget | undefined },
): NoteTarget | undefined {
  const { bed, selectedBed, selectedComposter } = shown;
  if (shown.showingSeedbed) return wholeSeedbed;
  if (!shown.showsToday) return undefined;
  if (bed) return noteArea ?? bedNoteTarget(bed);
  if (selectedComposter) return { kind: 'composter', id: selectedComposter.id, label: selectedComposter.name };
  if (selectedBed) return bedNoteTarget(selectedBed);
  return undefined;
}
