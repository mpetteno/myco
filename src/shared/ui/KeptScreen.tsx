/*
 * A screen kept mounted while another shows: hidden, inert, and with the ids of its fields
 * prefixed, so that they do not shadow the labels of the screen shown. Hidden screens stay
 * mounted rather than in React's `<Activity>`, which stops their effects: a hidden draft editor
 * must keep its bridge and its unload, sign-out and leave checks. See docs/architecture.md,
 * "Hidden screens".
 */

import type { ReactNode } from 'react';

import { FieldScope } from './FieldScope';

type Props = {
  shown: boolean;
  /** Put before the ids of its fields while it is hidden. */
  prefix: string;
  className?: string;
  /**
   * The screen's name (`data-workspace-screen`): the menu gives the focus to the heading of the
   * screen it opened by it (`WorkspaceNavigationProvider.tsx`), and tests find the screen by it.
   */
  screen?: string;
  children: ReactNode;
};

export function KeptScreen({ shown, prefix, className, screen, children }: Props) {
  return (
    <FieldScope prefix={shown ? '' : prefix}>
      <div data-workspace-screen={screen} hidden={!shown} inert={!shown} className={className}>
        {children}
      </div>
    </FieldScope>
  );
}
