/*
 * The bed editor's keyboard shortcuts: copy, paste and remove an area, Undo and Redo, with the
 * message a copy or paste leaves. See docs/areas.md, "Editor".
 */

import { useState } from 'react';

import type { Bed } from '@/domain/layout/bed';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import type { AreaClipboard } from '@/features/layout-editor/area/hooks/useAreaClipboard';
import type { BedPlanActions, BedPlanHistory, BedPlanView } from '@/features/layout-editor/bed/hooks/useBedEditor';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useEditorShortcuts } from '@/shared/keyboard/useEditorShortcuts';

/** The bed, its plan with its changes and history, the garden's copied area, and when the shortcuts work. */
export type BedShortcutOptions = {
  readonly bed: Bed;
  readonly plan: BedPlanView;
  readonly act: BedPlanActions;
  readonly history: BedPlanHistory;
  readonly areaClipboard: AreaClipboard;
  readonly enabled: boolean;
  /** Whether the keys may change the plan (paste, Undo, Redo, Delete); copying does not change it. */
  readonly canEdit: boolean;
  /** Whether Delete may remove the selected area. */
  readonly canRemove: boolean;
};

/** What the last copy or paste did, until it is dismissed. */
export type BedMessage = {
  readonly text: string;
  readonly dismiss: () => void;
};

/** The message a copy or paste left, and the copy and paste the inspector also offers. */
export type BedShortcuts = {
  readonly message: BedMessage;
  readonly copyArea: () => void;
  readonly pasteArea: () => void;
};

/** Listens for the shortcuts while enabled; a pasted area is selected without resize handles. */
export function useBedShortcuts(options: BedShortcutOptions): BedShortcuts {
  const { bed, plan, act, history, areaClipboard, enabled, canEdit, canRemove } = options;
  const { t } = useI18n();
  const display = useCatalogueText();
  const [message, setMessage] = useState('');
  const { selected } = plan;
  function copyArea() {
    if (!selected) return;
    areaClipboard.copy(selected);
    setMessage(t('keyboard.areaCopied', { name: display.area(selected, t) }));
  }
  function pasteArea() {
    const area = areaClipboard.paste(bed, plan.areaPlan);
    if (!area) {
      setMessage(t('keyboard.areaNoSpace'));
      return;
    }
    act.pasteArea(area);
    setMessage(t('keyboard.areaPasted', { name: display.area(area, t) }));
  }
  useEditorShortcuts({
    enabled,
    onCopy: selected ? copyArea : undefined,
    onPaste: canEdit && areaClipboard.hasCopy ? pasteArea : undefined,
    onUndo: canEdit && history.canUndo ? history.undo : undefined,
    onRedo: canEdit && history.canRedo ? history.redo : undefined,
    onRemove: canEdit && canRemove && selected ? act.removeSelected : undefined,
  });

  return { message: { text: message, dismiss: () => setMessage('') }, copyArea, pasteArea };
}
