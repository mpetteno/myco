/*
 * Whether a key press belongs to a field the person is typing or choosing in: an input, a
 * textarea, a select or editable text, also inside a shadow tree. A shortcut that listens on
 * the window checks this first and leaves such a key to the field.
 */

export function isTextEditingEvent(event: KeyboardEvent): boolean {
  return [event.target, ...event.composedPath()].some(
    (target) =>
      target instanceof Element && target.closest('input, textarea, select, [contenteditable], [role="textbox"]'),
  );
}
