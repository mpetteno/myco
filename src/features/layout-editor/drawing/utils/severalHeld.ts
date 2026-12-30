/*
 * The keys that add to what is chosen on a drawing, as in a list of files. See docs/areas.md, "Editor".
 */

/** Whether a press on a drawing adds to what is chosen: with Shift, Ctrl or Cmd held. */
export const severalHeld = ({ shiftKey, ctrlKey, metaKey }: MouseEvent | TouchEvent): boolean =>
  shiftKey || ctrlKey || metaKey;
