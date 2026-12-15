/*
 * What the header of the garden workspace reads from the page: which screen is open,
 * what is selected on it, and the ways out of it. useWorkspaceController.ts builds the
 * value on every render, and GardenTimelinePage.tsx adds the markup it draws. The screens
 * under the page ask for a header with their own title and way back; WorkspacePageHeader.tsx
 * joins the two.
 */

import { createContext, useContext } from 'react';
import type { ReactNode } from 'react';

import type { GardenDraft } from '@/domain/activities/gardenTimeline';
import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import type { NoteTarget } from '@/domain/notes/noteModel';
import type { BedFocus, GardenCorrection, GardenInspection } from '@/features/actual-state/utils/gardenInspection';
import type { GardenWorkspacePage, GardenWorkspaceView } from '@/features/gardens/utils/workspaceSession';
import type { AppUser } from '@/shared/account/appUser';

export type WorkspacePage = {
  user: AppUser;
  phone: boolean;
  page: GardenWorkspacePage;
  gardenView: GardenWorkspaceView;
  metadata: SavedGarden;
  inspection: GardenInspection;
  /** On a phone: the bed or composter opened from the recap, while Actual state shows it. */
  phoneInspection: { bedId?: string; composterId?: string } | undefined;
  /** On a phone: the bed whose draft is being chosen or edited. */
  phoneBedEdit: BedFocus | undefined;
  draft: GardenDraft | undefined;
  correction: GardenCorrection | undefined;
  /** A dialog of the timeline is open: planning, recording or correcting. */
  acting: boolean;
  chooserOpen: boolean;
  busy: boolean;
  reading: boolean;
  workLoaded: boolean;
  workError: boolean;
  /** The workspace's error with its refresh button, or nothing. A phone shows it under the header. */
  feedback: ReactNode;
  /** The request to choose a draft to plan in, or nothing. */
  planPrompt: ReactNode;
  /** Runs `operation` once unsaved work has been saved or given up. */
  request: (operation: () => void) => void;
  chooseGardens: () => void;
  openCalendarFromMenu: () => void;
  changePage: (next: GardenWorkspacePage, bed?: BedFocus) => void;
  changeGardenView: (next: GardenWorkspaceView) => void;
  backFromPhoneDraft: () => void;
  beginPlan: (bedId?: string) => void;
  /** Opens the list of drafts. With a bed, the chosen draft opens on that bed. */
  openDraftPicker: (bedId?: string) => void;
  openDraftActions: () => void;
  closePhoneInspection: () => void;
  openNotes: (location: { target?: NoteTarget; defaultTarget?: NoteTarget }) => void;
};

export const WorkspacePageContext = createContext<WorkspacePage | null>(null);

/** The workspace page a header belongs to. A header is only rendered under one, so a missing page is a bug. */
export function useWorkspacePage(): WorkspacePage {
  const page = useContext(WorkspacePageContext);
  if (!page) throw new Error('useWorkspacePage: no workspace page above this component');
  return page;
}
