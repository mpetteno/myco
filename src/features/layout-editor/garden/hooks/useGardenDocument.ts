/*
 * The garden document of one mounted editor, as React state: its session (the document, its
 * Undo history and its save queue) is made once, with the first render's garden, so another
 * garden needs a remount or adopt; the callbacks are read from the latest render. Each named
 * edit goes through the session, so every change it takes is saved. The owner hears each status of
 * the save as it changes, and a saved one once the editor goes. While a save is waiting or failed
 * the browser warns before unload. See docs/saved-gardens.md, "Autosave and access".
 */

import { useEffect, useState, useSyncExternalStore } from 'react';

import type { GardenDocument, SavedGarden } from '@/domain/gardens/gardenDocument';
import type { GardenChange } from '@/domain/gardens/gardenEdits';
import { GardenDocumentSession } from '@/features/gardens/utils/GardenDocumentSession';
import type { GardenDocumentSnapshot } from '@/features/gardens/utils/GardenDocumentSession';
import { conflicted } from '@/features/gardens/utils/GardenSaveQueue';
import type { GardenSaveStatus } from '@/features/gardens/utils/GardenSaveQueue';
import type { GardenLayout, GardenPersistence } from '@/features/layout-editor/garden/types/gardenLayout';
import { toDataError } from '@/shared/errors/dataError';
import type { DataError } from '@/shared/errors/dataError';
import { useLatest } from '@/shared/hooks/useLatest';
import type { Message, Translator } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';

/** How the document is saved, who hears of a change, and whether a workflow holds it. */
export type GardenDocumentOptions = {
  readonly save: (current: SavedGarden, document: GardenDocument) => Promise<SavedGarden>;
  readonly onSaved: (garden: SavedGarden) => void;
  /** Told of each change taken, Undo and Redo too. */
  readonly onEdit: () => void;
  /** Told each time the save's status changes, and that the garden is saved once the editor goes. */
  readonly onStatus?: (status: GardenSaveStatus) => void;
  readonly busy: boolean;
};

/** The document with its edits, and its save. */
export type GardenDocumentModel = { readonly layout: GardenLayout; readonly persistence: GardenPersistence };

export function useGardenDocument(garden: SavedGarden, options: GardenDocumentOptions): GardenDocumentModel {
  const { t } = useI18n();
  const latest = useLatest(options);
  const [session] = useState(
    () =>
      new GardenDocumentSession(garden, {
        save: (current, document) => latest.current.save(current, document),
        onSaved: (saved) => latest.current.onSaved(saved),
        onEdit: () => latest.current.onEdit(),
        onStatus: (status) => latest.current.onStatus?.(status),
      }),
  );
  const snapshot = useSyncExternalStore(session.subscribe, session.getSnapshot);

  useEffect(() => {
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (session.getSnapshot().status.state === 'saved') return;
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', beforeUnload);
    return () => window.removeEventListener('beforeunload', beforeUnload);
  }, [session]);
  // An editor that goes leaves no failure behind it.
  useEffect(() => () => latest.current.onStatus?.({ state: 'saved' }), [latest]);

  async function beforeLeaving(): Promise<DataError | null> {
    try {
      await session.flush();
      return null;
    } catch (problem) {
      return toDataError(problem);
    }
  }

  const locked = conflicted(snapshot.status);
  return {
    layout: gardenLayout(session, snapshot, t),
    persistence: {
      status: snapshot.status,
      locked,
      canEdit: !locked && !options.busy,
      retry: session.retry,
      beforeLeaving,
      discard: session.discard,
      lastSavedGarden: session.lastSavedGarden,
      adopt: session.adopt,
      followRename: session.followRename,
    },
  };
}

// The document shown and its named edits, each one change through the session.
function gardenLayout(session: GardenDocumentSession, snapshot: GardenDocumentSnapshot, t: Translator): GardenLayout {
  const context = { t, newId: () => crypto.randomUUID() };
  const edit = (change: GardenChange) => session.edit(change, context);
  const refusal = (change: GardenChange, onCreated?: (id: string) => void): Message | null => {
    const outcome = edit(change);
    if ('error' in outcome) return outcome.error;
    if (outcome.id) onCreated?.(outcome.id);
    return null;
  };
  const { document, canUndo, canRedo } = snapshot;
  return {
    ...document,
    undo: session.undo,
    redo: session.redo,
    canUndo,
    canRedo,
    applyDimensions: (dimensions) => refusal({ kind: 'dimensions', dimensions }),
    saveBed: (details, bedId, onCreated) => refusal({ kind: 'bed-saved', details, bedId }, onCreated),
    moveBed: (bedId, proposed) => void edit({ kind: 'bed-moved', bedId, proposed }),
    positionBed: (bedId, position) => refusal({ kind: 'bed-positioned', bedId, position }),
    resizeBed: (bedId, bounds) => void edit({ kind: 'bed-resized', bedId, bounds }),
    pasteBed: (copied) => {
      const outcome = edit({ kind: 'bed-pasted', copied });
      if ('error' in outcome) return null;
      return session.getSnapshot().document.beds.find((bed) => bed.id === outcome.id) ?? null;
    },
    renameBed: (bedId, name) => void edit({ kind: 'bed-renamed', bedId, name }),
    deleteBed: (bedId) => void edit({ kind: 'bed-deleted', bedId }),
    renameGarden: (name) => refusal({ kind: 'renamed', name }),
    saveBedPlan: (bedId, plans, size) => refusal({ kind: 'bed-planned', bedId, plans, size }),
    chooseCropMethod: (choice) => void edit({ kind: 'crops-established', choice }),
    saveComposter: (details, id, onCreated) => refusal({ kind: 'composter-saved', details, id }, onCreated),
    moveComposter: (id, proposed) => void edit({ kind: 'composter-moved', id, proposed }),
    deleteComposter: (id) => void edit({ kind: 'composter-deleted', id }),
  };
}
