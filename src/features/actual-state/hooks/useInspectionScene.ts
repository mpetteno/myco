/*
 * Everything the Actual state page reads from its props and its own state: the day in view,
 * the bed and the selection, what may change today, the notes target and the open panels.
 */

import { useMemo } from 'react';

import { transplantArea } from '@/domain/activities/transplantPositions';
import type { TransplantArea } from '@/domain/activities/transplantPositions';
import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import type { Composter } from '@/domain/layout/composter';
import type { CropColorMap } from '@/domain/layout/cropColors';
import type { NoteTarget } from '@/domain/notes/noteModel';
import { remainingInSeedbed } from '@/domain/seedbed/recordedSeedbed';
import type { InspectionProps } from '@/features/actual-state/types/inspectionPage';
import { inspectionDocument } from '@/features/actual-state/utils/gardenInspection';
import { inspectionAccess } from '@/features/actual-state/utils/inspectionAccess';
import type { InspectionAccess } from '@/features/actual-state/utils/inspectionAccess';
import { inspectionFocus } from '@/features/actual-state/utils/inspectionFocus';
import type { InspectionFocus } from '@/features/actual-state/utils/inspectionFocus';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { useGardenCropColors } from '@/features/layout-editor/planting/hooks/CropColorContext';
import { useToday } from '@/shared/hooks/useToday';
import { useWideLayout } from '@/shared/hooks/useWideLayout';

import { useBedTool } from './useBedTool';
import type { BedTools } from './useBedTool';
import { useInspectionPanels } from './useInspectionPanels';
import type { InspectionPanels } from './useInspectionPanels';

type Bed = GardenDocument['beds'][number];

/** The page's state and everything derived from it in one render. */
export type InspectionScene = InspectionFocus &
  InspectionAccess & {
    readonly document?: GardenDocument;
    readonly showingSeedbed: boolean;
    readonly calendarOpen: boolean;
    readonly transplantLayout?: TransplantArea;
    readonly colors: CropColorMap;
    readonly bed?: Bed;
    readonly selectedBed?: Bed;
    readonly selectedComposter?: Composter;
    readonly editingComposter?: Composter;
    readonly addingComposter: boolean;
    readonly composterFormOpen: boolean;
    readonly noteTarget?: NoteTarget;
    readonly panels: InspectionPanels;
    readonly bedTools: BedTools;
    readonly summaryActive: boolean;
    readonly gardenSummaryOpen: boolean;
    readonly settingsOpen: boolean;
  };

/** Holds the page's state and derives what it shows from its props. */
export function useInspectionScene(props: InspectionProps): InspectionScene {
  const { inspection, screen, navigation, calendar, seedbed, records, composters } = props;
  const display = useCatalogueText();
  const today = useToday();
  const wide = useWideLayout();
  const document = inspectionDocument(inspection);
  const calendarOpen = !!calendar.panel;
  const focus = inspectionFocus(inspection, {
    bedFocus: navigation.bedFocus,
    calendarOpen,
    seedbedEvents: seedbed.events,
    today,
  });
  // The record key has no date, and a refresh builds a new inspection for the same record: the
  // selection resets on what is shown, not on the object.
  const panels = useInspectionPanels([focus.key, inspection.kind, inspection.date, screen.view], composters.directId);
  const bedTools = useBedTool(focus.bedKey, focus.reviewingOutcome);
  const { transplantPlan, task } = focus;
  const transplantLayout = useMemo(
    () => (transplantPlan && document && task ? transplantArea(document, task) : undefined),
    [transplantPlan, document, task],
  );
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
  const editingComposter = panels.panel === 'edit-composter' ? selectedComposter : undefined;
  const addingComposter = panels.panel === 'add-composter';
  const currentCrop =
    showingSeedbed && panels.seedbedCrop && inspection.date === today
      ? remainingInSeedbed(seedbed.events ?? [], inspection.date).find((group) => group.key === panels.seedbedCrop)
      : undefined;
  const inGarden = !navigation.bedFocus && !calendarOpen;
  return {
    ...focus,
    ...access,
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
    noteTarget: currentCrop
      ? { kind: 'seedbed_crop', id: currentCrop.key, label: display.plant(currentCrop.crop) }
      : noteTarget(
          { showingSeedbed, currentScene: access.currentScene, bed, selectedBed, selectedComposter },
          bedTools,
        ),
    panels,
    bedTools,
    summaryActive: !!bed && !calendarOpen && bedTools.tool === 'summary' && (bedTools.controlsOpen ?? wide),
    gardenSummaryOpen:
      inGarden && !showingSeedbed && (!!document || !!records.plantStatistics) && panels.panel === 'summary',
    settingsOpen: inGarden && panels.panel === 'settings',
  };
}

// What a new note is about: the seedbed, the bed or its picked area, or the selected composter or bed.
function noteTarget(
  scene: Pick<InspectionScene, 'showingSeedbed' | 'currentScene' | 'bed' | 'selectedBed' | 'selectedComposter'>,
  bedTools: BedTools,
): NoteTarget | undefined {
  const { bed, selectedBed, selectedComposter } = scene;
  if (scene.showingSeedbed) return { kind: 'seedbed' };
  if (!scene.currentScene) return undefined;
  if (bed) return bedTools.noteArea ?? { kind: 'bed', id: bed.id, label: bed.name };
  if (selectedComposter) return { kind: 'composter', id: selectedComposter.id, label: selectedComposter.name };
  if (selectedBed) return { kind: 'bed', id: selectedBed.id, label: selectedBed.name };
  return undefined;
}
