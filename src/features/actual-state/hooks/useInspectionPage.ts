/*
 * The Actual state page in one render: its panels, held by one reducer, everything it shows,
 * derived from its props and those panels, and its commands. The panels start afresh when
 * another record, kind of inspection, day or view is shown (a refresh of the same one keeps
 * them), and the bed's tool when another bed, area or day is; a composter opened from the phone
 * recap opens again. The page puts both values in context for its parts (inspectionContext.ts).
 */

import { useReducer } from 'react';

import { transplantArea } from '@/domain/activities/transplantPositions';
import type { NoteTarget } from '@/domain/notes/noteModel';
import { remainingInSeedbed } from '@/domain/seedbed/recordedSeedbed';
import type { InspectionProps, InspectionShown } from '@/features/actual-state/types/inspectionPage';
import { inspectionDocument } from '@/features/actual-state/utils/gardenInspection';
import { inspectionAccess } from '@/features/actual-state/utils/inspectionAccess';
import { inspectionCommands } from '@/features/actual-state/utils/inspectionCommands';
import type { InspectionCommands } from '@/features/actual-state/utils/inspectionCommands';
import { inspectionFocus } from '@/features/actual-state/utils/inspectionFocus';
import { inspectionPanelsReducer, inspectionPanelsStart } from '@/features/actual-state/utils/inspectionPanels';
import type { InspectionPanels } from '@/features/actual-state/utils/inspectionPanels';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { useSettingsSave } from '@/features/layout-editor/garden/hooks/useSettingsSave';
import { useGardenCropColors } from '@/features/layout-editor/planting/hooks/CropColorContext';
import { useChanged } from '@/shared/hooks/useChanged';
import { useToday } from '@/shared/hooks/useToday';
import { useWideLayout } from '@/shared/hooks/useWideLayout';
import { useI18n } from '@/shared/i18n/I18nProvider';

/** The page in one render: what it shows and what it does. */
export type InspectionPage = { readonly shown: InspectionShown; readonly commands: InspectionCommands };

/** Holds the page's panels and builds what it shows and does from its props. */
export function useInspectionPage(props: InspectionProps): InspectionPage {
  const { inspection, screen, navigation, calendar, seedbed, records, composters } = props;
  const { t } = useI18n();
  const display = useCatalogueText();
  const today = useToday();
  const wide = useWideLayout();
  const [panels, send] = useReducer(inspectionPanelsReducer, composters.directId, inspectionPanelsStart);
  const document = inspectionDocument(inspection);
  const calendarOpen = !!calendar.panel;
  const focus = inspectionFocus(inspection, {
    bedFocus: navigation.bedFocus,
    calendarOpen,
    seedbedEvents: seedbed.events,
    today,
  });
  // The record key has no date, and a refresh builds a new inspection for the same record: the
  // panels start afresh on what is shown, not on the object.
  if (useChanged([focus.key, inspection.kind, inspection.date, screen.view, composters.directId]))
    send({ type: 'sceneChanged', directComposterId: composters.directId });
  if (useChanged([focus.bedKey])) send({ type: 'bedChanged' });
  const { transplantPlan, task } = focus;
  // The compiler keeps it while the plan, the document and the task stay the same.
  const transplantLayout = transplantPlan && document && task ? transplantArea(document, task) : undefined;
  const colors = useGardenCropColors(document?.beds ?? []);
  const showingSeedbed = screen.view === 'seedbed';
  const bed = document?.beds.find((value) => value.id === navigation.bedFocus?.id);
  const selectedBed = document?.beds.find((value) => value.id === panels.selected);
  const selectedComposter = document?.composters?.find((bin) => bin.id === panels.selected);
  const access = inspectionAccess(inspection, {
    ...records,
    today,
    loading: screen.loading,
    inBed: !!navigation.bedFocus,
    showingSeedbed,
    calendarOpen,
    calendarReviewing: calendar.reviewing,
    seedbedError: seedbed.error,
    onSaveComposters: composters.onSave,
    onNotes: props.onNotes,
  });
  const tool = bedTool(panels, focus);
  const editingComposter = panels.panel === 'edit-composter' ? selectedComposter : undefined;
  const addingComposter = panels.panel === 'add-composter';
  const currentCrop =
    showingSeedbed && panels.seedbedCrop && inspection.date === today
      ? remainingInSeedbed(seedbed.events ?? [], inspection.date).find((group) => group.key === panels.seedbedCrop)
      : undefined;
  const inGarden = !navigation.bedFocus && !calendarOpen;
  const settingsOpen = inGarden && panels.panel === 'settings';
  const settingsSave = useSettingsSave({
    settings: navigation.settings,
    open: settingsOpen,
    onClose: () => send({ type: 'panelClosed' }),
  });
  const shown: InspectionShown = {
    ...focus,
    ...access,
    props,
    document,
    showingSeedbed,
    calendarOpen,
    transplantLayout,
    colors,
    bed,
    selectedBed,
    selectedComposter,
    editingComposter,
    addingComposter,
    composterFormOpen: !!access.saveComposters && (addingComposter || !!editingComposter),
    inspectedComposter:
      (!screen.phone || screen.visible) && inGarden && !showingSeedbed && panels.panel === 'composter'
        ? selectedComposter
        : undefined,
    noteTarget: currentCrop
      ? { kind: 'seedbed_crop', id: currentCrop.key, label: display.plant(currentCrop.crop) }
      : noteTarget({ showingSeedbed, currentScene: access.currentScene, bed, selectedBed, selectedComposter }, tool),
    panels,
    bedTool: tool.tool,
    bedControlsOpen: tool.open,
    summaryActive: !!bed && !calendarOpen && tool.tool === 'summary' && (tool.open ?? wide),
    gardenSummaryOpen:
      inGarden && !showingSeedbed && (!!document || !!records.plantStatistics) && panels.panel === 'summary',
    settingsOpen,
    settingsPending: settingsSave.pending,
  };
  return { shown, commands: inspectionCommands(shown, send, { t, settingsSave }) };
}

// The tool of the bed in focus: the one chosen for it, else its area when an outcome is reviewed,
// else its summary; and the area a note on it is about.
function bedTool(
  panels: InspectionPanels,
  { bedKey, reviewingOutcome }: Pick<InspectionShown, 'bedKey' | 'reviewingOutcome'>,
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
  scene: Pick<InspectionShown, 'showingSeedbed' | 'currentScene' | 'bed' | 'selectedBed' | 'selectedComposter'>,
  { noteArea }: { noteArea: NoteTarget | undefined },
): NoteTarget | undefined {
  const { bed, selectedBed, selectedComposter } = scene;
  if (scene.showingSeedbed) return { kind: 'seedbed' };
  if (!scene.currentScene) return undefined;
  if (bed) return noteArea ?? { kind: 'bed', id: bed.id, label: bed.name };
  if (selectedComposter) return { kind: 'composter', id: selectedComposter.id, label: selectedComposter.name };
  if (selectedBed) return { kind: 'bed', id: selectedBed.id, label: selectedBed.name };
  return undefined;
}
