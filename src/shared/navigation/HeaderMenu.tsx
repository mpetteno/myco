import type { ComponentProps } from 'react';

import { ThemeToggle } from '@/shared/theme/ThemeToggle';

import { WorkspaceMenu } from './WorkspaceMenu';

type Props = ComponentProps<typeof WorkspaceMenu>;

/** The end of a page header: the theme chip, then the workspace menu. */
export function HeaderMenu(props: Props) {
  return (
    <>
      <ThemeToggle />
      <WorkspaceMenu {...props} />
    </>
  );
}
