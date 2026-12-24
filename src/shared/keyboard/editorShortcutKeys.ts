/*
 * The keys of the editor's Undo and Redo, as a tooltip shows them and as a screen reader is told
 * them: with the Command key on a Mac or an iPad, with Ctrl elsewhere. useEditorShortcuts.ts
 * listens for them. Copy, Paste, the Alt key and the key held while the wheel zooms a drawing are
 * named the same way, for the list of shortcuts and the line over a drawing.
 */

/** Keys written for a person, and for the `aria-keyshortcuts` attribute. */
export type Shortcut = { readonly shown: string; readonly ariaKeys: string };

/** The keys of Undo on this computer. */
export const undoShortcut = (): Shortcut => withCommandKey('Z');

/** The keys of Redo on this computer. */
export const redoShortcut = (): Shortcut =>
  usesCommandKey() ? { shown: '⇧⌘Z', ariaKeys: 'Shift+Meta+Z' } : { shown: 'Ctrl+Y', ariaKeys: 'Control+Y' };

/** The keys of Copy and of Paste on this computer. */
export const copyShortcut = (): Shortcut => withCommandKey('C');
export const pasteShortcut = (): Shortcut => withCommandKey('V');

/** The Alt key as this computer's keyboard marks it. */
export const altKeyName = (): string => (usesCommandKey() ? '⌥' : 'Alt');

/** The key that makes the wheel zoom a drawing, as a line over the drawing names it. */
export const wheelZoomKey = (): string => (usesCommandKey() ? '⌘' : 'Ctrl');

// A letter with the Command key where the keyboard has one, with Ctrl elsewhere.
const withCommandKey = (letter: string): Shortcut =>
  usesCommandKey()
    ? { shown: `⌘${letter}`, ariaKeys: `Meta+${letter}` }
    : { shown: `Ctrl+${letter}`, ariaKeys: `Control+${letter}` };

// Whether the keyboard has a Command key: a Mac's, or that of an iPad or iPhone.
const usesCommandKey = () => /Mac|iPhone|iPad/.test(navigator.userAgent);
