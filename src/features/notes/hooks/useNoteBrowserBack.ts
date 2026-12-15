/*
 * Makes the browser's Back button close an open note screen: while `open`, it adds one history
 * entry and, when Back removes it, calls onBack. If onBack answers false the entry is put back
 * and the screen stays. Closing the page is guarded by the note form's leave registration.
 */

import { useEffect } from 'react';

import { useLatest } from '@/shared/hooks/useLatest';

let nextEntry = 0;

export function useNoteBrowserBack(open: boolean, onBack: () => boolean): void {
  const back = useLatest(onBack);

  useEffect(() => {
    if (!open) return;
    const noteEntry = ++nextEntry;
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
