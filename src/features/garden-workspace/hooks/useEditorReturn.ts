/*
 * Which editor screen Back from the calendar or the catalogue returns to. The editors report
 * whether they show the garden or a bed while they are active; only the workspace knows whether
 * an editor is the screen underneath at all, so it tells the shell "garden" whenever another
 * screen is (Actual state, the draft picker, the seedbed). A new garden starts at "garden".
 */

import { useEffect, useState } from 'react';

import type { EditorContext } from '@/features/gardens/utils/workspaceSession';

/** Reports the screen Back returns to, and returns the setter the editors report through. */
export function useEditorReturn(
  editorUnderneath: boolean,
  report: ((context: EditorContext) => void) | undefined,
): (context: EditorContext) => void {
  const [reported, setReported] = useState<EditorContext>('garden');
  const context = editorUnderneath ? reported : 'garden';
  useEffect(() => report?.(context), [context, report]);
  return setReported;
}
