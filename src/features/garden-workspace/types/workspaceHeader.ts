/*
 * What a screen of the garden workspace asks of the header above it, and how the header
 * of the workspace is put together: its title, its mode, its navigation and its tools.
 */

import type { ReactNode } from 'react';

import type { NoteTarget } from '@/domain/notes/noteModel';
import type { GardenWorkspacePage, GardenWorkspaceView } from '@/features/gardens/utils/workspaceSession';
import type { AppUser } from '@/shared/account/appUser';

export type EditorHeaderContext = {
  title?: string;
  subtitle?: string;
  status?: ReactNode;
  focusKey?: string;
  bedId?: string;
  noteTarget?: NoteTarget;
  disabled?: boolean;
  backLabel?: string;
  back?: () => void;
  actions?: ReactNode;
};

export type EditorHeaderRenderer = (context: EditorHeaderContext) => ReactNode;

/** The text of the header and where its heading's focus is asked for. */
export type HeaderHeading = {
  readonly title: string;
  readonly subtitle?: string;
  readonly status?: ReactNode;
  /** A new key moves the focus to the heading, unless the header is hidden. */
  readonly focusKey?: string;
  readonly backLabel?: string;
};

/** Which header to draw: a phone's, a bed's, a correction's or the list of drafts'. */
export type HeaderMode = {
  readonly phone?: boolean;
  readonly draftPicker?: boolean;
  readonly correction?: boolean;
  readonly bed?: boolean;
};

/** The workspace page and view the header switches between, and its ways out. */
export type HeaderNavigation = {
  readonly page: GardenWorkspacePage;
  readonly onPage: (page: GardenWorkspacePage) => void;
  readonly view: GardenWorkspaceView;
  readonly onView: (view: GardenWorkspaceView) => void;
  readonly viewBusy?: boolean;
  /** Opens the list of gardens from the garden's name. */
  readonly onName?: () => void;
  readonly onBack: () => void;
};

/** The draft's tools, the notes and the screen's own actions; each button shows only with its handler. */
export type HeaderTools = {
  readonly onPlan?: () => void;
  readonly planDisabled?: boolean;
  readonly onDraftActions?: () => void;
  readonly onChooseDraft?: () => void;
  readonly onNotes?: () => void;
  readonly notesDisabled?: boolean;
  readonly actions?: ReactNode;
};

/** The app menu: its user, and where its garden and calendar entries go. */
export type HeaderMenu = {
  readonly user: AppUser;
  readonly onChooseGardens?: () => void;
  readonly onOpenCalendar: () => void;
};

/** The controls a header variant places: built once, placed where each variant wants them. */
export type HeaderParts = {
  readonly stateSelector: ReactNode;
  readonly viewSelector: ReactNode;
  readonly planAction: ReactNode;
  readonly draftButtons: ReactNode;
  readonly notesAction: ReactNode;
  /** The screen's own actions. */
  readonly actions: ReactNode;
};
