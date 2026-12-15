/*
 * The bed editor's keyboard shortcuts: copy, paste and remove an area, Undo and Redo, with the
 * message a copy or paste leaves. See docs/areas.md, "Editor".
 */

import { useState } from 'react';

import type { Bed } from '@/domain/layout/bed';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import type { AreaClipboard } from '@/features/layout-editor/area/hooks/useAreaClipboard';
import type { BedEditor } from '@/features/layout-editor/bed/hooks/useBedEditor';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useEditorShortcuts } from '@/shared/keyboard/useEditorShortcuts';

/** The bed and its editor, the garden's copied area, and when the shortcuts work. */
export type BedShortcutOptions = {
  readonly bed: Bed;
  readonly editor: BedEditor;
  readonly areaClipboard: AreaClipboard;
  readonly enabled: boolean;
  /** Whether the keys may change the plan (paste, Undo, Redo, Delete); copying does not change it. */
  readonly canEdit: boolean;
  /** Whether Delete may remove the selected area. */
  readonly canRemove: boolean;
};

/** The message a copy or paste left, and the copy and paste the inspector also offers. */
export type BedShortcuts = {
  readonly message: string;
  readonly dismiss: () => void;
  readonly copyArea: () => void;
  readonly pasteArea: () => void;
};

/** Listens for the shortcuts while enabled; a pasted area is selected without resize handles. */
export function useBedShortcuts(options: BedShortcutOptions): BedShortcuts {
  const { bed, editor, areaClipboard, enabled, canEdit, canRemove } = options;
  const { t } = useI18n();
  const display = useCatalogueText();
  const [message, setMessage] = useState('');
  const { draft } = editor;
  function copyArea() {
    if (!draft.selected) return;
    areaClipboard.copy(draft.selected);
    setMessage(t('keyboard.areaCopied', { name: display.area(draft.selected, t) }));
  }
  function pasteArea() {
    const area = areaClipboard.paste(bed, draft.plan);
    if (!area) {
      setMessage(t('keyboard.areaNoSpace'));
      return;
    }
    editor.setResizing(false);
    draft.setPlan({ ...draft.plan, areas: [...draft.plan.areas, area] });
    draft.setSelectedId(area.id);
    setMessage(t('keyboard.areaPasted', { name: display.area(area, t) }));
  }
  useEditorShortcuts({
    enabled,
    onCopy: draft.selected ? copyArea : undefined,
    onPaste: canEdit && areaClipboard.hasCopy() ? pasteArea : undefined,
    onUndo: canEdit && editor.canUndo ? editor.undo : undefined,
    onRedo: canEdit && editor.canRedo ? editor.redo : undefined,
    onRemove: canEdit && canRemove && draft.selected ? draft.removeSelected : undefined,
  });

  return { message, dismiss: () => setMessage(''), copyArea, pasteArea };
}
