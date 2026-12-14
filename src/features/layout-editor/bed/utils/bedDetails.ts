/*
 * Saving a bed's name and size from the bed editor, carrying its areas into the new size.
 * See docs/areas.md, "Editor".
 */

import type { Bed, BedDetails } from '@/domain/layout/bed';
import { resizeBedContents } from '@/domain/layout/resizeBedContents';
import type { BedEditor } from '@/features/layout-editor/bed/hooks/useBedEditor';
import type { Translator } from '@/shared/i18n/i18n';

/** The bed, its editor, and where the details are saved. */
export type BedDetailsSave = {
  readonly bed: Bed;
  readonly editor: BedEditor;
  readonly onSaveDetails: (details: BedDetails) => string | null;
  readonly t: Translator;
};

/**
 * Saves the details and returns why they were refused, or null. A new size waits for the plan
 * to be saved, and then starts the editor again from the resized bed, keeping the selected area.
 */
export function saveBedDetails(details: BedDetails, { bed, editor, onSaveDetails, t }: BedDetailsSave): string | null {
  const resizing = details.widthCm !== bed.widthCm || details.lengthCm !== bed.lengthCm;
  if (resizing && editor.dirty) return t('editor.finishAreaResize');
  const next = resizeBedContents(bed, { ...bed, ...details }, t);
  if (next.error) return next.error;
  const error = onSaveDetails(details);
  if (!error && resizing) {
    const selectedId = editor.draft.selectedId;
    editor.resetFromBed(next.bed);
    editor.draft.setSelectedId(selectedId);
  }
  return error;
}
