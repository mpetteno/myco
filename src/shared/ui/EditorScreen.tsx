import type { ReactNode } from 'react';

import { usePhoneLayout } from '@/shared/hooks/usePhoneLayout';
import { useVisualViewport } from '@/shared/hooks/useVisualViewport';

type EditorScreenProps = {
  header: ReactNode;
  /** Shown between the header and the content. */
  feedback?: ReactNode;
  children: ReactNode;
  /** Shown below the content, at the bottom of the screen. */
  toolbar: ReactNode;
  /** The content scrolls as one page. Without it the content is a column that fills the height. */
  scroll?: boolean;
};

export function EditorScreen({ header, feedback, children, toolbar, scroll = false }: EditorScreenProps) {
  const viewport = useVisualViewport();
  const phoneLayout = usePhoneLayout();
  return (
    <main
      style={{
        height: `var(--editor-height, ${viewport.heightPx}px)`,
        top: phoneLayout ? `var(--editor-top, ${viewport.topPx}px)` : undefined,
      }}
      className="relative flex min-h-0 flex-col overflow-hidden bg-stone-50 pt-[var(--editor-safe-top,env(safe-area-inset-top))] pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)] font-sans text-stone-900 dark:bg-stone-950 dark:text-stone-100"
    >
      {header}
      {feedback}
      <div
        data-page-scroll={scroll || undefined}
        className={`min-h-0 flex-1 ${scroll ? 'phone-page-scroll overflow-y-auto overscroll-contain' : 'flex flex-col'}`}
      >
        {children}
      </div>
      {toolbar}
    </main>
  );
}
