import type { ComponentProps } from 'react';

import { ThemeToggle } from '@/shared/theme/ThemeToggle';

import { WorkspaceNav } from './WorkspaceNav';

type Props = ComponentProps<typeof WorkspaceNav>;

/** The end of a page header: the theme chip, then the workspace menu. */
export function HeaderMenu(props: Props) {
  return (
    <>
      <ThemeToggle />
      <WorkspaceNav {...props} />
    </>
  );
}
