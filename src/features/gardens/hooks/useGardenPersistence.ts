/*
 * The save queue of one mounted garden editor, as React state. It is created once, with the
 * garden and callbacks of the first render, so another garden needs a remount or adopt. While a
 * save is waiting or failed the browser warns before unload; beforeLeaving waits for the queue
 * and returns the failure's message, or null; discard drops what a failed save left waiting. See docs/saved-gardens.md, "Autosave and access".
 */

import { useEffect, useState, useSyncExternalStore } from 'react';

import type { SavedGarden, GardenDocument } from '@/domain/gardens/gardenDocument';
import type { GardenSaveStatus } from '@/features/gardens/utils/GardenSaveQueue';
import { GardenSaveQueue } from '@/features/gardens/utils/GardenSaveQueue';
import { useI18n } from '@/shared/i18n/I18nProvider';

/** The save queue of one garden editor: its status, and what the editor asks of it. */
export type GardenPersistence = {
  status: GardenSaveStatus;
  enqueue: (document: GardenDocument) => void;
  beforeLeaving: () => Promise<string | null>;
  discard: () => void;
  getCurrent: () => SavedGarden;
  adopt: (garden: SavedGarden) => void;
};

export function useGardenPersistence(
  initial: SavedGarden,
  onSaved: (garden: SavedGarden) => void,
  save: (current: SavedGarden, document: GardenDocument) => Promise<SavedGarden>,
): GardenPersistence {
  const { t } = useI18n();
  const [queue] = useState(() => new GardenSaveQueue(initial, save, onSaved));
  const status = useSyncExternalStore(queue.subscribe, queue.getSnapshot);

  useEffect(() => {
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (queue.getSnapshot().state === 'saved') return;
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', beforeUnload);
    return () => window.removeEventListener('beforeunload', beforeUnload);
  }, [queue]);

  async function beforeLeaving(): Promise<string | null> {
    try {
      await queue.flush();
      return null;
    } catch {
      const { message, translationKey } = queue.getSnapshot();
      return translationKey ? t(translationKey) : message;
    }
  }

  return {
    status,
    enqueue: queue.enqueue,
    beforeLeaving,
    discard: queue.discard,
    getCurrent: queue.getCurrent,
    adopt: queue.adopt,
  };
}
