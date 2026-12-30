/*
 * The save of the screen a form of recorded work is drawn in. Care, the care put aside, the
 * materials spread and the photos of work are saved from forms drawn in several places; none of
 * them keeps a save beside the screen's. The garden's page offers its one save here, a change at a time with its other
 * changes (useWorkspaceWorkSave.ts of the garden workspace), and the plan of a draft offers its
 * runner's around its cards (usePlanWorkSave.ts). A form keeps its own pending and failure, and
 * sends through `useSaveWork`. See docs/code-style.md, "State".
 */

import type { QueryKey } from '@tanstack/react-query';
import { createContext, useContext } from 'react';

import type { Activity } from '@/domain/activities/activities';

/** A change of a garden's work, as a form hands it to the save of its screen. */
export type WorkChange = {
  /** The garden whose work changes. */
  readonly gardenId: string;
  /**
   * Names the change and what it sends, without its request id: the same key sent again, from any
   * screen, is the same request. A change that sends no request id has no key.
   */
  readonly key?: string;
  /** Sends the change, with one request id when it has a key, and answers the activity it saved, if any. */
  readonly send: (ids: readonly string[]) => Promise<Activity | void>;
  /** The reads the change changed: they are read again before the save answers. */
  readonly marks?: readonly QueryKey[];
};

/**
 * Saves a change, one at a time with the other saves of its screen, and shows the activity it
 * answers among the garden's work. Rejects with why it was not saved: its failure, or that
 * another change is still being saved.
 */
export type SaveWork = (change: WorkChange) => Promise<void>;

export const WorkSaveScope = createContext<SaveWork | null>(null);

/** The save of the screen above. A form of recorded work is only ever drawn under one, so a missing save is a bug. */
export function useSaveWork(): SaveWork {
  const save = useContext(WorkSaveScope);
  if (!save) throw new Error('useSaveWork: no screen above this form offers its save');
  return save;
}
