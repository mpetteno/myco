/*
 * The navigation model of the garden workspace, held with useReducer: the page, Actual state's
 * view and state shown, the list of drafts, the phone's screens, the dialogs and the questions. It
 * starts at the page, view and draft the address names for this garden; under an address that
 * names none, as the catalogue's or a calendar's, at the page the person came from, and else at
 * the garden's first. The moves send events; see utils/workspaceModel.ts.
 */

import { useReducer, useState } from 'react';

import type { WorkspaceEvent, WorkspaceModel } from '@/features/garden-workspace/types/workspaceModel';
import type { WorkspaceNavigation } from '@/features/garden-workspace/types/workspaceTypes';
import { startingModel, startingView, workspaceReducer } from '@/features/garden-workspace/utils/workspaceModel';
import { useLatest } from '@/shared/hooks/useLatest';
import { useAddress } from '@/shared/navigation/AddressProvider';
import { localDay } from '@/shared/units/days';

const reduce: (model: WorkspaceModel, event: WorkspaceEvent) => WorkspaceModel = workspaceReducer;

/** Where the workspace of one garden stands, and how to move it. */
export function useWorkspaceModel(gardenId: string, phoneLayout: boolean): WorkspaceNavigation {
  const { place, previous } = useAddress();
  const [initialView] = useState(() => startingView(place, previous, gardenId));
  const [model, send] = useReducer(reduce, initialView, (view) =>
    startingModel(view, { phoneLayout, today: localDay() }),
  );
  const [phoneVisited, setPhoneVisited] = useState(phoneLayout);
  if (phoneLayout && !phoneVisited) setPhoneVisited(true);
  const latest = useLatest(model);
  const shownStateRef = useLatest(model.shownState);
  return {
    ...model,
    model,
    initialView,
    phoneLayout,
    phoneVisited,
    send,
    shownStateRef,
    bedForNextDraft: () => latest.current.bedIdForNextDraft,
  };
}
