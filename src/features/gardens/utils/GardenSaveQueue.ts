/*
 * Saves the documents of one garden editor one at a time. While a save is in flight only the
 * newest waiting document is kept, and each save starts from the garden the previous one
 * returned, so its version is current. After a failure the document stays waiting and nothing
 * is sent until flush is called again, or discard drops it. See docs/saved-gardens.md, "Autosave and access".
 */

import type { GardenDocument, SavedGarden } from '@/domain/gardens/gardenDocument';
import { toDataError } from '@/shared/errors/dataError';
import type { DataError } from '@/shared/errors/dataError';

type Save = (current: SavedGarden, document: GardenDocument) => Promise<SavedGarden>;

/** Where the last document stands: saved, on its way, or failed with the error, whole (its
 * message key keeps its values). */
export type GardenSaveStatus =
  | { readonly state: 'saved' }
  | { readonly state: 'saving' }
  | { readonly state: 'error'; readonly error: DataError };

/** A save that failed: what the banner shows. */
export type FailedGardenSave = Extract<GardenSaveStatus, { readonly state: 'error' }>;

/** Whether the garden changed elsewhere, so the document cannot be saved over it until Reload. */
export function conflicted(status: GardenSaveStatus): boolean {
  return status.state === 'error' && status.error.kind === 'conflict';
}

export class GardenSaveQueue {
  private pending: GardenDocument | null = null;
  private running: Promise<void> | null = null;
  private listeners = new Set<() => void>();
  private status: GardenSaveStatus = { state: 'saved' };
  private current: SavedGarden;
  private readonly save: Save;
  private readonly onSaved: (garden: SavedGarden) => void;

  constructor(current: SavedGarden, save: Save, onSaved: (garden: SavedGarden) => void) {
    this.current = current;
    this.save = save;
    this.onSaved = onSaved;
  }

  getSnapshot = (): GardenSaveStatus => this.status;
  lastSavedGarden = (): SavedGarden => this.current;
  adopt = (garden: SavedGarden): void => {
    if (this.pending || this.running) throw new Error('Finish saving before refreshing the current garden.');
    this.current = garden;
    this.onSaved(garden);
    this.notify({ state: 'saved' });
  };
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  private notify(status: GardenSaveStatus) {
    this.status = status;
    this.listeners.forEach((listener) => listener());
  }

  enqueue = (document: GardenDocument): void => {
    this.pending = document;
    if (this.status.state !== 'error') void this.flush().catch(() => {});
  };

  /** Drops the document a failed save left waiting, so leaving no longer tries to send it. */
  discard = (): void => {
    this.pending = null;
    if (!this.running) this.notify({ state: 'saved' });
  };

  flush = (): Promise<void> => {
    if (this.running) return this.running;
    if (!this.pending) return Promise.resolve();
    this.notify({ state: 'saving' });
    this.running = this.drain().finally(() => {
      this.running = null;
    });
    return this.running;
  };

  private async drain() {
    while (this.pending) {
      const document = this.pending;
      this.pending = null;
      try {
        this.current = await this.save(this.current, document);
        this.onSaved(this.current);
      } catch (problem) {
        this.pending ??= document;
        const error = toDataError(problem);
        this.notify({ state: 'error', error });
        throw error;
      }
    }
    this.notify({ state: 'saved' });
  }
}
