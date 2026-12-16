/*
 * Makes the browser's Back button close an open note screen: while `open`, it adds one history
 * entry and, when Back removes it, calls onBack. If onBack answers false the entry is put back
 * and the screen stays. Closing the page is guarded by the note form's leave registration.
 * Each entry is named for this page load, and a mark left on the current entry by an earlier load
 * (a reload with a phone note open) is cleared on start, so it is never taken for a new note's entry.
 */

import { useEffect } from 'react';

import { useLatest } from '@/shared/hooks/useLatest';

const pageLoad = Math.random().toString(36).slice(2);
let nextEntry = 0;
let leftoverCleared = false;

export function useNoteBrowserBack(open: boolean, onBack: () => boolean): void {
  const back = useLatest(onBack);

  useEffect(() => {
    clearLeftoverEntry();
    if (!open) return;
    const noteEntry = newNoteEntry();
    const push = () => window.history.pushState({ ...window.history.state, mycoNote: noteEntry }, '');
    // Let React finish mounting before adding the entry, including in StrictMode.
    const timer = window.setTimeout(push, 0);
    function pop(event: PopStateEvent) {
      if (event.state?.mycoNote !== noteEntry && !back.current()) push();
    }
    window.addEventListener('popstate', pop);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('popstate', pop);
      if (window.history.state?.mycoNote === noteEntry) window.history.back();
    };
  }, [open, back]);
}

// Once per page load: drops the note mark an earlier load left on the current entry.
// A name for the history entry of one opened note. Counted here, outside React: the hook only asks for the next one.
function newNoteEntry(): string {
  nextEntry += 1;
  return `${pageLoad}:${nextEntry}`;
}

function clearLeftoverEntry() {
  if (leftoverCleared) return;
  leftoverCleared = true;
  const state: unknown = window.history.state;
  if (!state || typeof state !== 'object' || !('mycoNote' in state)) return;
  const { mycoNote: _leftover, ...rest } = state as Record<string, unknown>;
  window.history.replaceState(rest, '');
}
