/*
 * The garden document while one editor has it open: the document, its Undo history and its save
 * queue in one place. Every change it takes is saved, Undo and Redo too; a refused change, or one
 * that changes nothing, sends nothing and keeps the history. Its snapshot is one value, the same
 * until something in it changes, so React reads it with useSyncExternalStore. See
 * docs/saved-gardens.md, "Autosave and access".
 */

import { withBedRenamed } from '@/domain/gardens/bedRename';
import type { BedRename } from '@/domain/gardens/bedRename';
import type { GardenDocument, SavedGarden } from '@/domain/gardens/gardenDocument';
import { editGarden } from '@/domain/gardens/gardenEdits';
import type { GardenChange, GardenEditContext } from '@/domain/gardens/gardenEdits';
import { GardenSaveQueue } from '@/features/gardens/utils/GardenSaveQueue';
import type { GardenSaveStatus } from '@/features/gardens/utils/GardenSaveQueue';
import type { Message } from '@/shared/i18n/i18n';
import { changedThroughout, recorded, redone, startHistory, undone } from '@/shared/undo/undoHistory';
import type { UndoHistory } from '@/shared/undo/undoHistory';

/** The document shown, what Undo and Redo can do, and where its save stands. */
export type GardenDocumentSnapshot = {
  readonly document: GardenDocument;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  readonly status: GardenSaveStatus;
};

/** What the session asks of its owner. */
export type GardenDocumentCallbacks = {
  readonly save: (current: SavedGarden, document: GardenDocument) => Promise<SavedGarden>;
  readonly onSaved: (garden: SavedGarden) => void;
  /** Told of each change the session takes, Undo and Redo too. */
  readonly onEdit?: () => void;
  /** Told each time the save's status changes. */
  readonly onStatus?: (status: GardenSaveStatus) => void;
};

/** A change taken, with the id of the bed or composter it added; or why it is refused. */
export type GardenEditOutcome = { readonly id: string | undefined } | { readonly error: Message };

export class GardenDocumentSession {
  private history: UndoHistory<GardenDocument>;
  private readonly queue: GardenSaveQueue;
  private snapshot: GardenDocumentSnapshot;
  private readonly listeners = new Set<() => void>();
  private reported: GardenSaveStatus = { state: 'saved' };
  private readonly callbacks: GardenDocumentCallbacks;

  constructor(saved: SavedGarden, callbacks: GardenDocumentCallbacks) {
    this.callbacks = callbacks;
    this.history = startHistory(documentOf(saved));
    this.queue = new GardenSaveQueue(saved, callbacks.save, callbacks.onSaved);
    this.snapshot = this.read();
    this.queue.subscribe(() => {
      this.publish();
      this.report();
    });
  }

  getSnapshot = (): GardenDocumentSnapshot => this.snapshot;
  lastSavedGarden = (): SavedGarden => this.queue.lastSavedGarden();
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  /** Makes one change on the latest document. */
  edit = (change: GardenChange, context: GardenEditContext): GardenEditOutcome => {
    const result = editGarden(this.history.present, change, context);
    if ('error' in result) return result;
    this.take(recorded(this.history, result.document));
    return { id: result.id };
  };

  undo = (): void => this.take(undone(this.history));
  redo = (): void => this.take(redone(this.history));

  /** Sends what waits; it rejects with the failure, which the status also shows. */
  flush = (): Promise<void> => this.queue.flush();
  /** Sends what a failed save left waiting again; the status shows how it went. */
  retry = (): Promise<void> => this.queue.flush().catch(() => {});
  /** Drops what a failed save left waiting, so leaving no longer tries to send it. */
  discard = (): void => this.queue.discard();
  /** Takes the garden saved elsewhere as the one the next save starts from. */
  adopt = (garden: SavedGarden): void => this.queue.adopt(garden);
  /**
   * Follows a rename the database made in the garden as last saved, which it stored one version on.
   * Undo keeps its steps, each with the new name. A garden that calls the bed something else stays as it is.
   */
  followRename = (rename: BedRename): void => {
    const saved = this.queue.lastSavedGarden();
    const renamed = withBedRenamed(saved, rename);
    if (renamed === saved) return;
    this.queue.adopt({ ...renamed, version: saved.version + 1 });
    this.history = changedThroughout(this.history, (document) => withBedRenamed(document, rename));
    this.publish();
  };

  private take(next: UndoHistory<GardenDocument> | null) {
    if (!next) return;
    this.history = next;
    this.callbacks.onEdit?.();
    this.queue.enqueue(next.present);
    this.publish();
  }

  // Tells the owner a status that differs from the last one told.
  private report() {
    const status = this.queue.getSnapshot();
    const failure = (value: GardenSaveStatus) => (value.state === 'error' ? value.error : undefined);
    if (status.state === this.reported.state && failure(status) === failure(this.reported)) return;
    this.reported = status;
    this.callbacks.onStatus?.(status);
  }

  private read(): GardenDocumentSnapshot {
    const { past, present, future } = this.history;
    return {
      document: present,
      canUndo: past.length > 0,
      canRedo: future.length > 0,
      status: this.queue.getSnapshot(),
    };
  }

  private publish() {
    const next = this.read();
    const shown = this.snapshot;
    const same =
      next.document === shown.document &&
      next.canUndo === shown.canUndo &&
      next.canRedo === shown.canRedo &&
      next.status === shown.status;
    if (same) return;
    this.snapshot = next;
    this.listeners.forEach((listener) => listener());
  }
}

// The parts of a saved garden the editor changes: its place stays with the garden.
function documentOf({ name, dimensions, beds, seedbed, composters }: SavedGarden): GardenDocument {
  return { name, dimensions, beds, seedbed, composters };
}
