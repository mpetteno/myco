/*
 * Leaving a side panel of the garden editor by something else than its own Close: a tool that opens
 * another panel, a bed chosen on the drawing, Undo. What closes or replaces the panel asks to
 * save, discard or stay first when a form in the panel has changes.
 */

import { useRef } from 'react';
import type { RefObject } from 'react';

import { gardenViewReducer } from '@/features/layout-editor/garden/utils/gardenView';
import type { GardenViewEvent, GardenViewState } from '@/features/layout-editor/garden/utils/gardenView';
import { useWorkspaceNavigation } from '@/shared/navigation/workspaceNavigationContext';
import type { LeaveAction } from '@/shared/navigation/workspaceNavigationContext';

/** The element around the side panels, and the way out of them. */
export type SidebarLeave = {
  readonly sidebars: RefObject<HTMLDivElement | null>;
  /** Runs `action`, which sends `event`: at once when the event leaves the panel open or its forms are unchanged. */
  readonly leaveForms: (event: GardenViewEvent, action: LeaveAction) => void;
};

/** The way out of the panel that `view` has open. */
export function useSidebarLeave(view: GardenViewState): SidebarLeave {
  const navigation = useWorkspaceNavigation();
  const sidebars = useRef<HTMLDivElement>(null);
  return {
    sidebars,
    leaveForms: (event, action) => {
      const closes = gardenViewReducer(view, event).panel !== view.panel;
      if (closes && sidebars.current) navigation.requestLeave(action, sidebars.current);
      else action(false);
    },
  };
}
