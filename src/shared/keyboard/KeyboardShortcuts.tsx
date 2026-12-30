import { createContext, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';

import { usePhoneLayout } from '@/shared/hooks/usePhoneLayout';
import type { Translator } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Hint } from '@/shared/ui/Hint';
import { Sheet } from '@/shared/ui/Sheet';

import { altKeyName, copyShortcut, pasteShortcut, redoShortcut, undoShortcut } from './editorShortcutKeys';
import { isTextEditingEvent } from './isTextEditingEvent';

type ShortcutGroup = {
  readonly title: string;
  /** What to do before the keys of the group act. */
  readonly hint?: string;
  readonly rows: readonly { readonly label: string; readonly keys: string }[];
};

const ShortcutsListContext = createContext<(() => void) | null>(null);

/** Opens the list of keyboard shortcuts; null where there is none: on a phone and before the workspace. */
export const useShortcutsList = (): (() => void) | null => useContext(ShortcutsListContext);

/**
 * The workspace with its list of keyboard shortcuts over it. On a computer the question mark opens
 * the list, unless a field has the key or a dialog is open, and so does the menu's entry. The keys
 * themselves are listened for where they act: useEditorShortcuts.ts, the drawings and the camera.
 */
export function KeyboardShortcuts({ offered, children }: { offered: boolean; children: ReactNode }) {
  const listed = !usePhoneLayout() && offered;
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!listed) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== '?' || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
      if (isTextEditingEvent(event) || document.querySelector('dialog[open]')) return;
      event.preventDefault();
      setOpen(true);
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [listed]);
  return (
    <ShortcutsListContext value={listed ? () => setOpen(true) : null}>
      {children}
      {open && listed && <ShortcutsSheet onClose={() => setOpen(false)} />}
    </ShortcutsListContext>
  );
}

function ShortcutsSheet({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();
  return (
    <Sheet title={t('shortcuts.title')} onClose={onClose}>
      <div className="space-y-5">
        {shortcutGroups(t).map(({ title, hint, rows }) => (
          <section key={title} className="space-y-2">
            <h3 className="font-semibold">{title}</h3>
            {hint && <Hint size="sm">{hint}</Hint>}
            <dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-6 gap-y-2 text-sm">
              {rows.map(({ label, keys }) => (
                <div key={label} className="col-span-2 grid grid-cols-subgrid items-baseline">
                  <dt>{label}</dt>
                  <dd className="text-right">
                    <kbd className="rounded border border-stone-300 bg-stone-50 px-1.5 py-0.5 font-sans text-xs whitespace-nowrap dark:border-stone-700 dark:bg-stone-800">
                      {keys}
                    </kbd>
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </Sheet>
  );
}

// Every shortcut of the app, by where it acts, with its keys as this computer's keyboard has them.
function shortcutGroups(t: Translator): readonly ShortcutGroup[] {
  return [
    {
      title: t('shortcuts.editing'),
      rows: [
        { label: t('editor.undo'), keys: undoShortcut().shown },
        { label: t('editor.redo'), keys: redoShortcut().shown },
        { label: t('shortcuts.copy'), keys: copyShortcut().shown },
        { label: t('shortcuts.paste'), keys: pasteShortcut().shown },
        { label: t('shortcuts.remove'), keys: t('shortcuts.keyRemove') },
        { label: t('shortcuts.several'), keys: t('shortcuts.keyShiftClick') },
      ],
    },
    {
      title: t('shortcuts.drawing'),
      hint: t('shortcuts.drawingFocus'),
      rows: [
        { label: t('shortcuts.select'), keys: t('shortcuts.keyArrows') },
        { label: t('shortcuts.open'), keys: t('shortcuts.keyEnter') },
        { label: t('shortcuts.deselect'), keys: 'Esc' },
        { label: t('shortcuts.moveView'), keys: t('shortcuts.keyShiftArrows') },
        { label: t('shortcuts.zoom'), keys: t('shortcuts.keyZoom') },
        { label: t('shortcuts.moveBed'), keys: t('shortcuts.keyAltArrows', { alt: altKeyName() }) },
      ],
    },
    { title: t('shortcuts.everywhere'), rows: [{ label: t('shortcuts.show'), keys: '?' }] },
  ];
}
