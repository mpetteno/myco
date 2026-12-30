/*
 * Test harness: mounts the garden editor as the workspace does, under a plain header that
 * shows the screen's back button, title, subtitle and actions, the theme toggle and the app
 * menu, saving into the stand-ins' fixture (`saves`). Mount it in the workspace's navigation,
 * as the app does (`inWorkspace` in tests/support/ui/navigation.mjs).
 */

import { useEffect, useRef, useState } from 'react';

import { GardenEditor } from '@/features/layout-editor/garden/components/GardenEditor';
import type { EditorBridge } from '@/features/layout-editor/garden/types/editorBridge';
import type { EditorHeaderContext, EditorHeaderRenderer } from '@/features/layout-editor/garden/types/editorHeader';
import type { GardenEditorInput } from '@/features/layout-editor/garden/types/gardenEditor';
import type { GardenEditorHost } from '@/features/layout-editor/garden/types/gardenEditorHost';
import { draftSaveTexts } from '@/features/records/api/activityErrors';
import { dataErrorOfKind } from '@/shared/errors/dataError';
import { WorkspaceMenu } from '@/shared/navigation/WorkspaceMenu';
import { ThemeToggle } from '@/shared/theme/ThemeToggle';

import { wordedBy } from './stand-ins/failures';
import { fixture, passGate } from './stand-ins/fixture';

// Like the workspace's header, a new focus key moves the focus to the heading.
function PlainHeader({ context }: { context: EditorHeaderContext }) {
  const { title, subtitle, status, back, backLabel, disabled, actions, focusKey } = context;
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (focusKey) heading.current?.focus();
  }, [focusKey]);
  return (
    <header data-page-header>
      {back && (
        <button type="button" disabled={disabled} onClick={back}>
          {backLabel ?? 'Back'}
        </button>
      )}
      {title && (
        <div>
          <h1 ref={heading} tabIndex={-1}>
            {title}
          </h1>
          {subtitle}
          {status}
        </div>
      )}
      {actions}
      <ThemeToggle />
      <WorkspaceMenu />
    </header>
  );
}

const plainHeader: EditorHeaderRenderer = (context) => <PlainHeader context={context} />;

export function TestGardenPage(props: Omit<GardenEditorInput, 'host'>) {
  const bridge = useRef<EditorBridge>(null);
  const beds = fixture().recordedBeds;
  const [host] = useState<GardenEditorHost>(() => ({
    kind: 'draft',
    bridge,
    renderHeader: plainHeader,
    // Nothing is recorded, unless the test says which beds: a bed's name is the draft's own.
    bedNames: { status: 'ready', recorded: beds && { beds, save: async () => {}, onReload: () => {} } },
    save: async (current, document) => {
      const data = fixture();
      if (!data.saves) data.saves = [];
      data.saves.push(document);
      // A failed save comes out as the draft repository throws it.
      await passGate(data.save, wordedBy(draftSaveTexts));
      if (data.gardenConflict) throw dataErrorOfKind('conflict');
      const next = { ...current, ...document, version: current.version + 1 };
      data.currentGarden = next;
      return next;
    },
  }));
  return <GardenEditor {...props} host={host} />;
}
