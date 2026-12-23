/*
 * One copied bed of the garden editor, its Ctrl/Cmd+C and Ctrl/Cmd+V shortcuts, and the message
 * that says what happened. A copy keeps the bed's name, size and area plan, not its position or
 * id: the caller's onPaste places it, and returns null when there is no room.
 * See docs/planting.md, "Lay out the garden".
 */

import { useState } from 'react';

import type { Bed, BedCopy } from '@/domain/layout/bed';
import type { SizeCm } from '@/domain/layout/garden';
import { useClipboard } from '@/shared/hooks/useClipboard';
import { messageText } from '@/shared/i18n/i18n';
import type { Message } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useEditorShortcuts } from '@/shared/keyboard/useEditorShortcuts';
import { formatSize } from '@/shared/units/length';

type BedClipboardOptions = {
  selectedBed?: Bed;
  onPaste: (copied: BedCopy) => Bed | null;
  onSelect: (id: string) => void;
  enabled?: boolean;
};

export type BedClipboardFeedback = { text: string; error: boolean; dismiss: () => void };

/** Copying and pasting beds, with the message that says what happened. */
export type BedClipboard = {
  feedback: BedClipboardFeedback;
  copy: () => void;
  /** Returns false when nothing was pasted. */
  paste: () => boolean;
  canCopy: boolean;
  canPaste: boolean;
};

export function useBedClipboard({ selectedBed, onPaste, onSelect, enabled = true }: BedClipboardOptions): BedClipboard {
  const { t, locale } = useI18n();
  const { copied: copiedBed, copy: keepCopy } = useClipboard<BedCopy>();
  // What the last copy or paste said, worded on each render, with the size of the bed it pasted.
  const [said, setSaid] = useState<{ message: Message; size?: SizeCm; error: boolean } | null>(null);

  function copy() {
    if (!selectedBed) return;
    const { name, widthCm, lengthCm, areaPlan } = selectedBed;
    keepCopy({ name, widthCm, lengthCm, ...(areaPlan ? { areaPlan } : {}) });
    setSaid({ message: { key: 'editor.bedCopied', values: { name } }, error: false });
  }

  function paste() {
    if (!copiedBed) return false;
    const pasted = onPaste(copiedBed);
    if (!pasted) {
      setSaid({ message: { key: 'editor.bedNoSpace' }, error: true });
      return false;
    }
    onSelect(pasted.id);
    setSaid({
      message: { key: 'editor.bedPasted', values: { name: pasted.name } },
      size: { widthCm: pasted.widthCm, lengthCm: pasted.lengthCm },
      error: false,
    });
    return true;
  }

  useEditorShortcuts({ enabled, onCopy: selectedBed ? copy : undefined, onPaste: copiedBed ? paste : undefined });

  return {
    feedback: {
      text: said
        ? messageText(t, said.size ? withSize(said.message, formatSize(said.size, locale)) : said.message)
        : '',
      error: !!said?.error,
      dismiss: () => setSaid(null),
    },
    copy,
    paste,
    canCopy: !!selectedBed,
    canPaste: !!copiedBed,
  };
}

const withSize = (message: Message, size: string): Message => ({ ...message, values: { ...message.values, size } });
