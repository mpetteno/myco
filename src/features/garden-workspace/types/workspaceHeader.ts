/*
 * The header of the garden workspace: the page it reads, which the workspace builds
 * (utils/workspaceScreens.ts), and the view hooks/useWorkspaceHeader.ts works out of it for the
 * screen under it, which the phone and wide layouts place. What an editor screen asks of it is in
 * features/layout-editor/garden/types/editorHeader.ts.
 */

import type { ReactNode } from 'react';

import type { GardenDraft } from '@/domain/activities/gardenTimeline';
import type { NoteTarget } from '@/domain/notes/noteModel';
import type { BedFocus, GardenCorrection, GardenInspection } from '@/features/actual-state/utils/gardenInspection';
import type { GardenWorkspacePage, GardenWorkspaceView } from '@/shared/navigation/address';

/** Where the workspace stands, as its header reads it. */
export type HeaderData = {
  readonly phone: boolean;
  /** The day it is, from the shared clock. */
  readonly today: string;
  readonly page: GardenWorkspacePage;
  readonly gardenView: GardenWorkspaceView;
  readonly gardenName: string;
  readonly inspection: GardenInspection;
  /** On a phone: the bed or composter opened from the recap, while Actual state shows it. */
  readonly phoneInspection: { readonly bedId?: string; readonly composterId?: string } | undefined;
  /** On a phone: the bed whose draft is being chosen or edited. */
  readonly phoneBedEdit: BedFocus | undefined;
  readonly draft: GardenDraft | undefined;
  readonly correction: GardenCorrection | undefined;
  /** A dialog of the timeline is open: planning, recording or correcting. */
  readonly acting: boolean;
  readonly chooserOpen: boolean;
  /** On the drafts page, the list of drafts shows in place of a draft (`WorkspaceShown`). */
  readonly choosingDraft: boolean;
  readonly busy: boolean;
  readonly reading: boolean;
  readonly workLoaded: boolean;
  readonly workError: boolean;
};

/** What the header's controls and its way back do. */
export type HeaderCommands = {
  /** Runs `operation` once unsaved work has been saved or given up. */
  readonly request: (operation: () => void) => void;
  readonly chooseGardens: () => void;
  readonly changePage: (next: GardenWorkspacePage, bed?: BedFocus) => void;
  readonly changeGardenView: (next: GardenWorkspaceView) => void;
  readonly backFromPhoneDraft: () => void;
  readonly beginPlan: (bedId?: string) => void;
  /** Opens the list of drafts. With a bed, the chosen draft opens on that bed. */
  readonly openDraftPicker: (bedId?: string) => void;
  readonly openDraftActions: () => void;
  readonly closePhoneInspection: () => void;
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
  readonly page: GardenWorkspacePage;
  readonly onPage: (page: GardenWorkspacePage) => void;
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
  readonly actions: ReactNode;
};

/** The header as useWorkspaceHeader works it out for one screen, for the phone layout or the wide one. */
export type WorkspaceHeaderView = {
  readonly phone: boolean;
  /** No controls, only the title, its line, the menu and a way back: a screen opened from a phone's recap. */
  readonly plain: boolean;
  readonly correction: boolean;
  /** The screen under the header is a bed, with its own way back. */
  readonly bed: boolean;
  readonly title: string;
  readonly subtitle: string | undefined;
  readonly status: ReactNode;
  /** A new key moves the focus to the heading, unless the header is hidden. */
  readonly focusKey: string | undefined;
  readonly back: { readonly label: string; readonly go: () => void };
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
