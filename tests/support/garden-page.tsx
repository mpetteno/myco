/*
 * Test harness: mounts the garden editor as the workspace does, under a plain header that
 * shows the screen's back button, title, subtitle and actions, the theme toggle and the app
 * menu, saving into the stand-ins' fixture (`saves`). A test that mounts it without the app's
 * navigation gets one here.
 */

import { useEffect, useRef, useState } from 'react';

import type { EditorHeaderContext, EditorHeaderRenderer } from '@/features/garden-workspace/types/workspaceHeader';
import { GardenEditor } from '@/features/layout-editor/garden/components/GardenEditor';
import type { GardenEditorProps } from '@/features/layout-editor/garden/components/GardenEditor';
import type { HistoryDraftBridge } from '@/features/layout-editor/garden/types/editorBridge';
import type { GardenSession } from '@/features/layout-editor/garden/types/gardenSession';
import { timelineTexts } from '@/features/records/api/timelineErrors';
import { dataError } from '@/shared/errors/dataError';
import { WorkspaceNav } from '@/shared/navigation/WorkspaceNav';
import { WorkspaceNavigation } from '@/shared/navigation/WorkspaceNavigation';
import { useWorkspaceNavigation } from '@/shared/navigation/workspaceNavigationContext';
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
      <WorkspaceNav />
    </header>
  );
}

const plainHeader: EditorHeaderRenderer = (context) => <PlainHeader context={context} />;

export function TestGardenPage(props: Omit<GardenEditorProps, 'session'>) {
  const navigation = useWorkspaceNavigation();
  const bridge = useRef<HistoryDraftBridge>(null);
  const [session] = useState<GardenSession>(() => ({
    bridge,
    renderHeader: plainHeader,
    save: async (current, document) => {
      const data = fixture();
      if (!data.saves) data.saves = [];
      data.saves.push(document);
      // A failed save comes out as the draft repository throws it.
      await passGate(data.save, wordedBy(timelineTexts));
      if (data.gardenConflict) throw dataError('editor.gardenConflict', { kind: 'conflict' });
      const next = { ...current, ...document, version: current.version + 1 };
      data.currentGarden = next;
      return next;
    },
  }));
  const editor = <GardenEditor {...props} session={session} />;
  if (navigation) return editor;
  return (
    <WorkspaceNavigation destination="gardens" onNavigate={() => {}}>
      {editor}
    </WorkspaceNavigation>
  );
}
