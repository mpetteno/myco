/*
 * What the Actual state page does on a click: open and close its panels, select and inspect
 * garden objects, pan the garden's canvas, and add, move, edit or remove composters on today's
 * record. Each command sends the panels' events; none hands out a setter. The camera's moves go
 * through the page's handle, which the commands carry.
 */

import type { ComponentProps, Dispatch } from 'react';

import type { BedPosition } from '@/domain/layout/bedMovement';
import { composterBounds, getComposterMovePosition, saveComposterInLayout } from '@/domain/layout/composter';
import type { NoteTarget } from '@/domain/notes/noteModel';
import type { InspectionNavigation, InspectionShown } from '@/features/actual-state/types/inspectionPage';
import type { BedTool, InspectionPanelsEvent } from '@/features/actual-state/utils/inspectionPanels';
import type { CameraHandle } from '@/features/canvas/utils/cameraHandle';
import type { ComposterForm } from '@/features/composters/components/ComposterForm';
import type { SettingsSave } from '@/features/layout-editor/garden/hooks/useSettingsSave';
import { messageText } from '@/shared/i18n/i18n';
import type { Translator } from '@/shared/i18n/i18n';

/** The page's commands. */
export type InspectionCommands = {
  readonly closeCalendar: () => void;
  /** Opens or closes the calendar beside the page, closing any panel. */
  readonly toggleCalendar: () => void;
  /** The summary of the bed in focus, or the garden's. */
  readonly showSummary: () => void;
  readonly toggleSettings: () => void;
  readonly openMore: () => void;
  readonly closePanel: () => void;
  readonly openDrafts: () => void;
  /** An action on the inspected day, from the More sheet. */
  readonly act: InspectionNavigation['onAction'];
  readonly selectGardenObject: (id: string | null, options: { activate: boolean }) => void;
  readonly inspectBed: (id: string) => void;
  readonly selectBedArea: (id: string | null) => void;
  readonly showBedTool: (state: { tool: BedTool; open: boolean }) => void;
  readonly selectNoteArea: (target: NoteTarget | undefined) => void;
  /** Moves the garden canvas's camera. */
  readonly camera: CameraHandle;
  readonly togglePan: () => void;
  readonly chooseSeedbedCrop: (key: string | undefined) => void;
  readonly startComposter: () => void;
  readonly saveComposter: ComponentProps<typeof ComposterForm>['onSave'];
  readonly moveComposter: (id: string, proposed: BedPosition) => void;
  /** Absent unless an existing composter is being edited and can be saved. */
  readonly removeComposter?: () => void;
  readonly editComposter: () => void;
  /** Closes the composter's panel, or goes back to the phone recap it was opened from. */
  readonly closeComposter: () => void;
  /** Closes the composter form: back to the composter it edited, or to nothing. */
  readonly closeEditor: () => void;
  /** The save of the garden settings panel. */
  readonly settingsSave: SettingsSave;
};

// What the commands send their events with.
type Send = Dispatch<InspectionPanelsEvent>;

/** Builds the page's commands for the render that shows `shown`. */
export function inspectionCommands(
  shown: InspectionShown,
  send: Send,
  {
    t,
    settingsSave,
    camera,
  }: { readonly t: Translator; readonly settingsSave: SettingsSave; readonly camera: CameraHandle },
): InspectionCommands {
  return {
    ...panelCommands(shown, send),
    ...gardenCommands(shown, send),
    ...composterCommands(shown, send, t),
    settingsSave,
    camera,
  };
}

// Closes the calendar beside the page, if it is open.
function closeCalendar({ calendar }: InspectionShown['props']) {
  if (calendar.panel) calendar.onClose();
}

// The bed in focus shows `tool`, its panel open or closed.
function showBedTool({ bedKey }: InspectionShown, send: Send) {
  return (state: { tool: BedTool; open: boolean }) => send({ type: 'bedToolShown', key: bedKey, ...state });
}

// The page's panels and sheets: the calendar, the summaries, settings, More and its actions.
function panelCommands(shown: InspectionShown, send: Send) {
  const { props, bed } = shown;
  const { navigation, calendar } = props;
  return {
    closeCalendar: () => closeCalendar(props),
    toggleCalendar: () => {
      send({ type: 'panelClosed' });
      calendar.onToggle();
    },
    showSummary: () => {
      closeCalendar(props);
      if (bed) showBedTool(shown, send)({ tool: 'summary', open: !shown.summaryActive });
      else send({ type: 'summaryToggled' });
    },
    toggleSettings: () => {
      closeCalendar(props);
      send({ type: 'settingsToggled' });
    },
    openMore: () => {
      closeCalendar(props);
      send({ type: 'moreOpened' });
    },
    closePanel: () => send({ type: 'panelClosed' }),
    openDrafts: () => {
      send({ type: 'panelClosed' });
      navigation.onDrafts();
    },
    act: (action, inspection) => {
      send({ type: 'panelClosed' });
      navigation.onAction(action, inspection);
    },
  } satisfies Partial<InspectionCommands>;
}

// The garden and the bed in focus: selecting, inspecting, the bed's tool, the camera, the seedbed crop.
function gardenCommands(shown: InspectionShown, send: Send) {
  const { props, document, bedKey } = shown;
  const { navigation, calendar } = props;
  return {
    selectGardenObject: (id, { activate }) => {
      const opensComposter =
        activate && !!id && !!document?.composters?.some((bin) => bin.id === id) && !calendar.reviewing;
      if (opensComposter) closeCalendar(props);
      send({ type: 'objectSelected', id, activate, opensComposter });
    },
    inspectBed: (id) => {
      send({ type: 'panelClosed' });
      navigation.onBedFocus(document?.beds.find((item) => item.id === id));
    },
    selectBedArea: (id) => {
      if (id !== null) {
        closeCalendar(props);
        showBedTool(shown, send)({ tool: 'area', open: true });
      } else if (shown.bedTool === 'area') send({ type: 'bedToolCleared' });
    },
    showBedTool: showBedTool(shown, send),
    selectNoteArea: (target) => send({ type: 'noteAreaChosen', key: bedKey, target }),
    togglePan: () => send({ type: 'panToggled' }),
    chooseSeedbedCrop: (key) => send({ type: 'seedbedCropChosen', key }),
  } satisfies Partial<InspectionCommands>;
}

// Today's composters: adding, saving, moving, editing and removing one, and closing its panels.
function composterCommands(shown: InspectionShown, send: Send, t: Translator) {
  const { props, document, panels } = shown;
  const { composters } = props;
  return {
    startComposter: () => send({ type: 'composterStarted', id: crypto.randomUUID() }),
    saveComposter: (details) => {
      const { editingComposter, saveComposters } = shown;
      const id = editingComposter?.id ?? panels.newComposterId;
      if (!saveComposters || !id) return t('composter.unavailable');
      const layout = document ?? { ...props.screen.garden, beds: [] };
      const result = saveComposterInLayout(layout, details, { id, editing: !!editingComposter });
      if (result.error !== undefined) return messageText(t, result.error);
      return saveComposters(
        result.composters,
        editingComposter
          ? { kind: 'edited', bin: details, previous: editingComposter }
          : { kind: 'added', bin: details },
      );
    },
    moveComposter: (id, proposed) => moveComposter(shown, id, proposed),
    removeComposter: removeAction(shown, send),
    editComposter: () => send({ type: 'composterEditStarted' }),
    closeComposter: () => {
      if (composters.directId) composters.onCloseDirect();
      else send({ type: 'panelClosed' });
    },
    closeEditor: () => send({ type: 'editorClosed', editing: !!shown.editingComposter }),
  } satisfies Partial<InspectionCommands>;
}

// Moves a composter on today's record to where it fits nearest the proposed place.
function moveComposter({ document, saveComposters }: InspectionShown, id: string, proposed: BedPosition) {
  if (!document?.composters || !saveComposters) return;
  const bin = document.composters.find((item) => item.id === id);
  if (!bin) return;
  const position = getComposterMovePosition(composterBounds(bin), proposed, [
    ...document.beds,
    ...document.composters.map(composterBounds),
  ]);
  if (!position || (position.xCm === bin.xCm && position.yCm === bin.yCm)) return;
  void saveComposters(
    document.composters.map((item) => (item.id === id ? { ...item, ...position } : item)),
    { kind: 'moved', bin },
    { inBanner: true },
  );
}

// Removes the composter being edited; offered only for an existing composter that can be saved.
function removeAction(
  { document, editingComposter, saveComposters }: InspectionShown,
  send: Send,
): (() => void) | undefined {
  if (!editingComposter || !saveComposters) return undefined;
  return () => {
    send({ type: 'removeAnswered', error: null });
    void saveComposters(
      (document?.composters ?? []).filter((bin) => bin.id !== editingComposter.id),
      { kind: 'removed', bin: editingComposter },
    ).then((error) => send({ type: 'removeAnswered', error }));
  };
}
