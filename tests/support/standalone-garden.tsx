/* Test harness: mounts the garden editor on its own, saving into the stand-ins' fixture (`saves`). */

import { useRef, useState } from 'react';
import type { ComponentProps } from 'react';

import type { HistoryDraftBridge } from '@/features/actual-state/types/historyDraft';
import { GardenPage } from '@/features/layout-editor/garden/components/GardenPage';
import type { GardenSession } from '@/features/layout-editor/garden/types/gardenSession';
import { storageError } from '@/shared/errors/gardenErrors';

import { fixture } from './stand-ins/fixture';

export function StandaloneGardenPage(props: Omit<ComponentProps<typeof GardenPage>, 'session'>) {
  const bridge = useRef<HistoryDraftBridge>(null);
  const [session] = useState<GardenSession>(() => ({
    bridge,
    onValidityChange: () => {},
    save: async (current, document) => {
      const data = fixture();
      (data.saves ??= []).push(document);
      await data.save?.();
      if (data.gardenConflict) throw storageError('editor.gardenConflict', { conflict: true });
      const next = { ...current, ...document, version: current.version + 1 };
      data.currentGarden = next;
      return next;
    },
  }));
  return <GardenPage {...props} session={session} />;
}
