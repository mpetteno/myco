/* Test harness: mounts the garden editor on its own, saving through the editor fixture. */

import { useRef, useState } from 'react';
import type { ComponentProps } from 'react';

import type { GardenDocument, SavedGarden } from '@/domain/gardens/gardenDocument';
import type { HistoryDraftBridge } from '@/features/actual-state/types/historyDraft';
import { GardenPage } from '@/features/layout-editor/garden/components/GardenPage';
import type { GardenSession } from '@/features/layout-editor/garden/components/GardenPage';

type Fixture = { saves: GardenDocument[]; save: () => Promise<void>; currentGarden?: SavedGarden };

export function StandaloneGardenPage(props: Omit<ComponentProps<typeof GardenPage>, 'session'>) {
  const bridge = useRef<HistoryDraftBridge>(null);
  const [session] = useState<GardenSession>(() => ({
    bridge,
    onValidityChange: () => {},
    save: async (current, document) => {
      const fixture = (globalThis as unknown as { __editorFixture: Fixture }).__editorFixture;
      fixture.saves.push(document);
      await fixture.save();
      const next = { ...current, ...document, version: current.version + 1 };
      fixture.currentGarden = next;
      return next;
    },
  }));
  return <GardenPage {...props} session={session} />;
}
