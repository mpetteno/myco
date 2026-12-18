import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';

import { FieldScope } from '@/shared/ui/FieldScope';

type Props = {
  active: boolean;
  /** The picker shows in place of the editor. */
  choosing: boolean;
  /** A recorded layout is corrected: its editor shows in place of the draft's. */
  correcting: boolean;
  header: ReactNode;
  editor: ReactNode;
  correctionEditor?: ReactNode;
  /** The draft picker. */
  children: ReactNode;
};

export function GardenDraftPage({ active, choosing, correcting, header, editor, correctionEditor, children }: Props) {
  const hidden = choosing || correcting;
  const screen = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!active) return;
    const target = choosing
      ? screen.current?.querySelector<HTMLElement>('#garden-draft-heading')
      : [...(screen.current?.querySelectorAll<HTMLElement>('[data-page-header] h1') ?? [])].find(
          (heading) => !heading.closest('[hidden], [inert]'),
        );
    target?.focus({ preventScroll: true });
  }, [active, choosing]);

  return (
    <section ref={screen} data-garden-page="drafts" className="flex h-full min-h-0 flex-col [--editor-height:100%]">
      {choosing && (
        <>
          {header}
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            {children}
          </div>
        </>
      )}
      <FieldScope prefix={hidden ? 'hidden-named-draft-' : ''}>
        <div hidden={hidden} inert={hidden} className="min-h-0 flex-1">
          {editor}
        </div>
      </FieldScope>
      {correcting && <div className="min-h-0 flex-1">{correctionEditor}</div>}
    </section>
  );
}
