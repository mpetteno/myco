import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';

import { useI18n } from '@/shared/i18n/I18nProvider';
import { isShown } from '@/shared/ui/focusIfShown';
import { KeptScreen } from '@/shared/ui/KeptScreen';

type Props = {
  active: boolean;
  /** The list of drafts shows in place of the editor. */
  draftListOpen: boolean;
  /** A recorded layout is corrected: its editor shows in place of the draft's. */
  correcting: boolean;
  header: ReactNode;
  editor: ReactNode;
  correctionEditor?: ReactNode;
  /** The list of drafts. */
  children: ReactNode;
};

export function GardenDraftPage({
  active,
  draftListOpen,
  correcting,
  header,
  editor,
  correctionEditor,
  children,
}: Props) {
  const { t } = useI18n();
  const hidden = draftListOpen || correcting;
  const screen = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!active) return;
    const target = draftListOpen
      ? screen.current?.querySelector<HTMLElement>('#garden-draft-heading')
      : [...(screen.current?.querySelectorAll<HTMLElement>('[data-page-header] h1') ?? [])].find(isShown);
    target?.focus({ preventScroll: true });
  }, [active, draftListOpen]);

  return (
    <section ref={screen} aria-label={t('draft.list')} className="flex h-full min-h-0 flex-col [--editor-height:100%]">
      {draftListOpen && (
        <>
          {header}
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            {children}
          </div>
        </>
      )}
      <KeptScreen shown={!hidden} prefix="hidden-named-draft-" className="min-h-0 flex-1">
        {editor}
      </KeptScreen>
      {correcting && <div className="min-h-0 flex-1">{correctionEditor}</div>}
    </section>
  );
}
