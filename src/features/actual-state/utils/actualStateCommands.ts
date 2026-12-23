/*
 * What the Actual state page does on a click: open and close its panels, select and inspect
 * garden objects, pan the garden's canvas, and add, move, edit or remove composters on today's
 * record. Each command sends the panels' events; none hands out a setter. What closes a panel or puts
 * another in its place asks about the panel's changed form first. The camera's moves go through the
 * page's handle, which the commands carry.
 */

import type { ComponentProps, Dispatch } from 'react';

import {
  composterBounds,
  composterMovePosition,
  sameComposterDetails,
  saveComposterInLayout,
} from '@/domain/layout/composter';
import type { PointCm } from '@/domain/layout/geometry';
import type { NoteTarget } from '@/domain/notes/notes';
import type { ActualStateNavigation, ActualStateShown } from '@/features/actual-state/types/actualStatePage';
import { actualStatePanelsReducer } from '@/features/actual-state/utils/actualStatePanels';
import type { BedTool, ActualStatePanelsEvent } from '@/features/actual-state/utils/actualStatePanels';
import type { CameraHandle } from '@/features/canvas/utils/cameraHandle';
import type { ComposterForm } from '@/features/composters/components/ComposterForm';
import type { SettingsSave } from '@/features/layout-editor/garden/hooks/useSettingsSave';
import { dataError, invalidError } from '@/shared/errors/dataError';
import type { DataError } from '@/shared/errors/dataError';

/** The page's commands. */
export type ActualStateCommands = {
  readonly closeCalendar: () => void;
  /** Opens or closes the calendar beside the page, closing any panel. */
  readonly toggleCalendar: () => void;
  /** The summary of the bed in focus, or the garden's. */
  readonly showSummary: () => void;
  readonly toggleSettings: () => void;
  readonly openMore: () => void;
  readonly closePanel: () => void;
  readonly openDrafts: () => void;
  /** An action on the day shown, from the More sheet. */
  readonly act: ActualStateNavigation['onAction'];
  readonly selectGardenObject: (id: string | null, options: { openDetails: boolean }) => void;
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
  readonly moveComposter: (id: string, proposed: PointCm) => void;
  /** Resolves to why the removal was refused, or null. Absent unless an existing composter is being edited and can be saved. */
  readonly removeComposter?: () => Promise<DataError | null>;
  readonly editComposter: () => void;
  /** Closes the composter's panel, or goes back to the phone recap it was opened from. */
  readonly closeComposter: () => void;
  /** Closes the composter form: back to the composter it edited, or to nothing. */
  readonly closeEditor: () => void;
  /** The save of the garden settings panel. */
  readonly settingsSave: SettingsSave;
};

// What the commands send their events with.
type Send = Dispatch<ActualStatePanelsEvent>;

/** What the commands use beside what the page shows. */
export type ActualStateCommandScope = {
  readonly settingsSave: SettingsSave;
  readonly camera: CameraHandle;
  /** Runs what closes or replaces the open panel, after asking about its changed form. */
  readonly leavePanel: (action: () => void) => void;
};

type LeavePanel = ActualStateCommandScope['leavePanel'];

/** Builds the page's commands for the render that shows `shown`. */
export function actualStateCommands(
  shown: ActualStateShown,
  send: Send,
  { settingsSave, camera, leavePanel }: ActualStateCommandScope,
): ActualStateCommands {
  return {
    ...panelCommands(shown, send, leavePanel),
    ...gardenCommands(shown, send, leavePanel),
    ...composterCommands(shown, send, leavePanel),
    settingsSave,
    camera,
  };
}

// Closes the calendar beside the page, if it is open.
function closeCalendar({ calendar }: ActualStateShown['props']) {
  if (calendar.panel) calendar.onClose();
}

// The bed in focus shows `tool`, its panel open or closed.
function showBedTool({ bedKey }: ActualStateShown, send: Send) {
  return (state: { tool: BedTool; open: boolean }) => send({ type: 'bedToolShown', key: bedKey, ...state });
}

// The page's panels and sheets: the calendar, the summaries, settings, More and its actions.
function panelCommands(shown: ActualStateShown, send: Send, leavePanel: LeavePanel) {
  const { props, bed } = shown;
  const { navigation, calendar } = props;
  return {
    closeCalendar: () => closeCalendar(props),
    toggleCalendar: () =>
      leavePanel(() => {
        send({ type: 'panelClosed' });
        calendar.onToggle();
      }),
    showSummary: () =>
      leavePanel(() => {
        closeCalendar(props);
        if (bed) showBedTool(shown, send)({ tool: 'summary', open: !shown.summaryActive });
        else send({ type: 'summaryToggled' });
      }),
    toggleSettings: () =>
      leavePanel(() => {
        closeCalendar(props);
        // Closing is named, not toggled: saving the panel's form may have closed it already.
        send({ type: shown.settingsOpen ? 'panelClosed' : 'settingsToggled' });
      }),
    openMore: () =>
      leavePanel(() => {
        closeCalendar(props);
        send({ type: 'moreOpened' });
      }),
    closePanel: () => send({ type: 'panelClosed' }),
    openDrafts: () => {
      send({ type: 'panelClosed' });
      navigation.onDrafts();
    },
    act: (action, shownState) => {
      send({ type: 'panelClosed' });
      navigation.onAction(action, shownState);
    },
  } satisfies Partial<ActualStateCommands>;
}

// The garden and the bed in focus: selecting, opening, the bed's tool, the camera, the seedbed crop.
function gardenCommands(shown: ActualStateShown, send: Send, leavePanel: LeavePanel) {
  const { props, scene, bedKey } = shown;
  const { navigation, calendar } = props;
  return {
    selectGardenObject: (id, { openDetails }) => {
      const opensComposter =
        openDetails && !!id && !!scene?.composters?.some((composter) => composter.id === id) && !calendar.reviewing;
      const event = { type: 'objectSelected', id, openDetails, opensComposter } as const;
      const select = () => {
        if (opensComposter) closeCalendar(props);
        send(event);
      };
      if (actualStatePanelsReducer(shown.panels, event).panel === shown.panels.panel) select();
      else leavePanel(select);
    },
    inspectBed: (id) =>
      leavePanel(() => {
        send({ type: 'panelClosed' });
        navigation.onBedFocus(scene?.beds.find((item) => item.id === id));
      }),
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
  } satisfies Partial<ActualStateCommands>;
}

// Today's composters: adding, saving, moving, editing and removing one, and closing its panels.
function composterCommands(shown: ActualStateShown, send: Send, leavePanel: LeavePanel) {
  const { props, scene, panels } = shown;
  const { composters } = props;
  return {
    startComposter: () => leavePanel(() => send({ type: 'composterStarted', id: crypto.randomUUID() })),
    saveComposter: (details) => {
      const { editingComposter, saveComposters } = shown;
      const id = editingComposter?.id ?? panels.newComposterId;
      if (!saveComposters || !id) return dataError('composter.unavailable');
      const layout = scene ?? { ...props.screen.garden, beds: [] };
      const result = saveComposterInLayout(layout, details, { id, editing: !!editingComposter });
      if (result.error !== undefined) return invalidError(result.error);
      // A composter added by a save whose answer was lost is in the layout by now, though its form still adds it.
      const previous = scene?.composters?.find((composter) => composter.id === id);
      if (previous && sameComposterDetails(previous, details)) {
        send({ type: 'shownStateChanged', directComposterId: composters.directId, savedComposterId: id });
        return null;
      }
      return saveComposters(
        result.composters,
        previous ? { kind: 'edited', composter: details, previous } : { kind: 'added', composter: details },
        { savedId: id },
      );
    },
    moveComposter: (id, proposed) => moveComposter(shown, id, proposed),
    removeComposter: removeAction(shown),
    editComposter: () => send({ type: 'composterEditStarted' }),
    closeComposter: () => {
      if (composters.directId) composters.onCloseDirect();
      else send({ type: 'panelClosed' });
    },
    closeEditor: () => send({ type: 'editorClosed', editing: !!shown.editingComposter }),
  } satisfies Partial<ActualStateCommands>;
}

// Moves a composter on today's record to where it fits nearest the proposed place.
function moveComposter({ scene, saveComposters }: ActualStateShown, id: string, proposed: PointCm) {
  if (!scene?.composters || !saveComposters) return;
  const composter = scene.composters.find((item) => item.id === id);
  if (!composter) return;
  const position = composterMovePosition(composterBounds(composter), proposed, [
    ...scene.beds,
    ...scene.composters.map(composterBounds),
  ]);
  if (!position || (position.xCm === composter.xCm && position.yCm === composter.yCm)) return;
  void saveComposters(
    scene.composters.map((item) => (item.id === id ? { ...item, ...position } : item)),
    { kind: 'moved', composter },
    { inBanner: true },
  );
}

// Removes the composter being edited; offered only for an existing composter that can be saved.
function removeAction({
  scene,
  editingComposter,
  saveComposters,
}: ActualStateShown): ActualStateCommands['removeComposter'] {
  if (!editingComposter || !saveComposters) return undefined;
  return () =>
    saveComposters(
      (scene?.composters ?? []).filter((composter) => composter.id !== editingComposter.id),
      { kind: 'removed', composter: editingComposter },
    );
}
