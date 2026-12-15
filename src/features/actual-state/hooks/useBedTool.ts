/*
 * The tool an inspected bed shows (its summary or an area) and the area picked for notes. Both
 * belong to one bed on one scene, and start afresh when the bed, its area or the day changes.
 */

import { useState } from 'react';

import type { NoteTarget } from '@/domain/notes/noteModel';
import type { BedTool } from '@/features/actual-state/components/ReadOnlyBed';
import { useChanged } from '@/shared/hooks/useChanged';

/** The bed's tool and note area, and how to change them. */
export type BedTools = {
  readonly tool: BedTool;
  /** Whether the tool's panel is open; undefined leaves it to the layout. */
  readonly controlsOpen: boolean | undefined;
  readonly noteArea: NoteTarget | undefined;
  readonly show: (state: { tool: BedTool; open: boolean }) => void;
  readonly clear: () => void;
  readonly selectNoteArea: (target: NoteTarget | undefined) => void;
};

/** Holds the tool of the bed `bedKey` names; a plant outcome under review opens on its area. */
export function useBedTool(bedKey: string, reviewingOutcome: boolean): BedTools {
  const [noteArea, setNoteArea] = useState<{ key: string; target: NoteTarget }>();
  const [bedTool, setBedTool] = useState<{ key: string; tool: BedTool; open: boolean }>();
  const active = bedTool?.key === bedKey ? bedTool : undefined;
  if (useChanged([bedKey])) {
    setBedTool(undefined);
    setNoteArea(undefined);
  }
  return {
    tool: active?.tool ?? (reviewingOutcome ? 'area' : 'summary'),
    controlsOpen: active?.open ?? (reviewingOutcome ? true : undefined),
    noteArea: noteArea?.key === bedKey ? noteArea.target : undefined,
    show: ({ tool, open }) => setBedTool({ key: bedKey, tool, open }),
    clear: () => setBedTool(undefined),
    selectNoteArea: (target) => setNoteArea(target ? { key: bedKey, target } : undefined),
  };
}
