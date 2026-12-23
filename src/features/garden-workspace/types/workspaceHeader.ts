/*
 * The header of the garden workspace: the page it reads, which the workspace builds
 * (utils/workspaceScreens.ts), and the view hooks/useWorkspaceHeader.ts works out of it for the
 * screen under it, which the phone and wide layouts place. What an editor screen asks of it is in
 * features/layout-editor/garden/types/editorHeader.ts.
 */

import type { ReactNode } from 'react';

import type { GardenDraft } from '@/domain/activities/drafts';
import type { NoteTarget } from '@/domain/notes/notes';
import type { BedFocus, GardenCorrection, ShownState } from '@/features/actual-state/utils/shownState';
import type { WorkspacePage, GardenWorkspaceView } from '@/shared/navigation/address';

/** Where the workspace stands, as its header reads it. */
export type HeaderData = {
  readonly phoneLayout: boolean;
  /** The day it is, from the shared clock. */
  readonly today: string;
  readonly page: WorkspacePage;
  readonly gardenView: GardenWorkspaceView;
  readonly gardenName: string;
  readonly shownState: ShownState;
  /** On a phone: the bed or composter opened from the recap, while Actual state shows it. */
  readonly phoneFocus: { readonly bedId?: string; readonly composterId?: string } | undefined;
  /** On a phone: the bed whose draft is being chosen or edited. */
  readonly phoneBedEdit: BedFocus | undefined;
  readonly draft: GardenDraft | undefined;
  readonly correction: GardenCorrection | undefined;
  /** The dialog of a change is open: planning, recording or correcting. */
  readonly acting: boolean;
  readonly draftListOpen: boolean;
  /** On the drafts page, the list of drafts shows in place of a draft (`WorkspaceShown`). */
  readonly draftListShown: boolean;
  readonly busy: boolean;
  readonly reading: boolean;
  readonly workLoaded: boolean;
  readonly workError: boolean;
};

/** What the header's controls and its way back do. */
export type HeaderCommands = {
  /** Runs `operation` once unsaved work has been saved or given up. */
  readonly whenLeaveAllowed: (operation: () => void) => void;
  readonly chooseGardens: () => void;
  readonly changePage: (next: WorkspacePage, bed?: BedFocus) => void;
  readonly changeGardenView: (next: GardenWorkspaceView) => void;
  readonly backFromPhoneDraft: () => void;
  readonly beginPlan: (bedId?: string) => void;
  /** Opens the list of drafts. With a bed, the chosen draft opens on that bed. */
  readonly openDraftList: (bedId?: string) => void;
  readonly openDraftActions: () => void;
  readonly closePhoneFocus: () => void;
  readonly openNotes: (location: { target?: NoteTarget; defaultTarget?: NoteTarget }) => void;
};

/** The workspace's notices: its error, with a way to read everything again, and the request to choose a draft to plan in. */
export type WorkspaceNotices = {
  readonly error: string | undefined;
  /** A refresh is reading the work. */
  readonly refreshing: boolean;
  /** Clears the error and reads everything again. */
  readonly retry: () => void;
  /** Planning was asked for with no draft open: the person is to choose one. */
  readonly planRequested: boolean;
  readonly cancelPlanPrompt: () => void;
};

/** The workspace page the header belongs to. A phone shows the notices under the header. */
export type HeaderPage = {
  readonly data: HeaderData;
  readonly commands: HeaderCommands;
  readonly notices: WorkspaceNotices;
};

/** The header's controls: the page and view it switches between, the draft's tools, the notes and the screen's own actions. Each button shows only with its handler. */
export type HeaderControls = {
  readonly page: WorkspacePage;
  readonly onPage: (page: WorkspacePage) => void;
  readonly view: GardenWorkspaceView;
  /** Missing where the view does not change: in Drafts and in a correction. */
  readonly onView: ((view: GardenWorkspaceView) => void) | undefined;
  readonly viewBusy: boolean;
  /** Opens the list of gardens from the garden's name. */
  readonly onName: (() => void) | undefined;
  readonly onPlan: (() => void) | undefined;
  readonly planDisabled: boolean;
  readonly onDraftActions: (() => void) | undefined;
  readonly onChooseDraft: (() => void) | undefined;
  readonly onNotes: (() => void) | undefined;
  readonly notesDisabled: boolean;
  /** Why Notes is off, when the person can only read everything again. */
  readonly notesReason: string | undefined;
  readonly actions: ReactNode;
};

/** The header as useWorkspaceHeader works it out for one screen, for the phone layout or the wide one. */
export type WorkspaceHeaderView = {
  readonly isPhone: boolean;
  /** No controls, only the title, its line, the menu and a way back: a screen opened from a phone's recap. */
  readonly isPlain: boolean;
  readonly isCorrection: boolean;
  /** The screen under the header is a bed, with its own way back. */
  readonly isBed: boolean;
  readonly title: string;
  readonly subtitle: string | undefined;
  readonly status: ReactNode;
  /** A new key moves the focus to the heading, unless the header is hidden. */
  readonly focusKey: string | undefined;
  /** `nested` when the screen was opened from another under this header, as a bed from the map. */
  readonly back: { readonly label: string; readonly go: () => void; readonly nested: boolean };
  readonly busy: boolean;
  /** In Drafts the page selector stands beside the title. */
  readonly stateBesideTitle: boolean;
  /** On a phone, the controls that do not fit go into a Tools sheet. */
  readonly toolsSheet: boolean;
  readonly controls: HeaderControls;
  readonly onChooseGardens: () => void;
};

/** The controls a layout places: built once, placed where each layout wants them. */
export type HeaderParts = {
  readonly stateSelector: ReactNode;
  readonly viewSelector: ReactNode;
  readonly planAction: ReactNode;
  readonly draftButtons: ReactNode;
  readonly notesAction: ReactNode;
  /** The screen's own actions. */
  readonly actions: ReactNode;
};
