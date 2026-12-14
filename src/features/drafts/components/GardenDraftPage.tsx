import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';

import type { GardenCorrection } from '@/features/actual-state/utils/gardenInspection';
import { FieldScope } from '@/shared/ui/FieldScope';

import { DraftPicker } from './DraftPicker';
import type { PickerProps } from './DraftPicker';

type Props = PickerProps & {
  selectedId?: string;
  active: boolean;
  chooserOpen: boolean;
  header: ReactNode;
  correction?: GardenCorrection;
  editor: ReactNode;
  correctionEditor?: ReactNode;
};

export function GardenDraftPage({
  active,
  chooserOpen,
  header,
  correction,
  editor,
  correctionEditor,
  selectedId,
  ...picker
}: Props) {
  const choosing = !correction && (chooserOpen || !selectedId);
  const hidden = choosing || !!correction;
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
            <DraftPicker {...picker} />
          </div>
        </>
      )}
      <FieldScope prefix={hidden ? 'hidden-named-draft-' : ''}>
        <div hidden={hidden} inert={hidden} className="min-h-0 flex-1">
          {editor}
        </div>
      </FieldScope>
      {correction && <div className="min-h-0 flex-1">{correctionEditor}</div>}
    </section>
  );
}
