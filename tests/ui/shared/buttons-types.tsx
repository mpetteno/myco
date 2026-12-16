/*
 * Type tests for the kit's buttons: lines the type checker must refuse. `npm run typecheck`
 * reads this file, and fails on a `@ts-expect-error` under which nothing is wrong.
 */

import { IconButton } from '@/shared/ui/IconButton';

/** An icon says nothing to a screen reader, so an icon button without a name is refused. */
export const unnamed = (
  // @ts-expect-error -- `label` is required
  <IconButton>
    <svg aria-hidden="true" />
  </IconButton>
);
