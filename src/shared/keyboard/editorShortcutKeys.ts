/*
 * The keys of the editor's Undo and Redo, as a tooltip shows them and as a screen reader is told
 * them: with the Command key on a Mac or an iPad, with Ctrl elsewhere. useEditorShortcuts.ts
 * listens for them. The key held while the wheel zooms a drawing is named the same way.
 */

/** Keys written for a person, and for the `aria-keyshortcuts` attribute. */
export type Shortcut = { readonly shown: string; readonly ariaKeys: string };

/** The keys of Undo on this computer. */
export const undoShortcut = (): Shortcut =>
  usesCommandKey() ? { shown: '⌘Z', ariaKeys: 'Meta+Z' } : { shown: 'Ctrl+Z', ariaKeys: 'Control+Z' };

/** The keys of Redo on this computer. */
export const redoShortcut = (): Shortcut =>
  usesCommandKey() ? { shown: '⇧⌘Z', ariaKeys: 'Shift+Meta+Z' } : { shown: 'Ctrl+Y', ariaKeys: 'Control+Y' };

/** The key that makes the wheel zoom a drawing, as a line over the drawing names it. */
export const wheelZoomKey = (): string => (usesCommandKey() ? '⌘' : 'Ctrl');

// Whether the keyboard has a Command key: a Mac's, or that of an iPad or iPhone.
const usesCommandKey = () => /Mac|iPhone|iPad/.test(navigator.userAgent);
