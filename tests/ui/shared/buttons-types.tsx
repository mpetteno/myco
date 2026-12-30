/*
 * Type tests for the kit's buttons: lines the type checker must refuse. `npm run typecheck`
 * reads this file, and fails on a `@ts-expect-error` under which nothing is wrong.
 */

import { Button } from '@/shared/ui/Button';
import { IconButton } from '@/shared/ui/IconButton';
import { ListRow } from '@/shared/ui/ListRow';

/** An icon says nothing to a screen reader, so an icon button without a name is refused. */
export const unnamed = (
  // @ts-expect-error -- `label` is required
  <IconButton>
    <svg aria-hidden="true" />
  </IconButton>
);

/** A button has the looks its table names, and no other. */
export const unknownLook = (
  // @ts-expect-error -- `text` is not a look
  <Button variant="text">Crops</Button>
);

/** A list row writes its own lines: what it says comes through `title` and `detail`. */
export const rowWithChildren = (
  // @ts-expect-error -- a row takes no children
  <ListRow title="Kitchen garden">400 × 300 cm</ListRow>
);

/** A list row has one look, which the caller cannot change. */
export const rowWithClasses = (
  // @ts-expect-error -- a row takes no class list
  <ListRow title="Kitchen garden" className="border-0" />
);
