/* What the garden settings panel may change in the open garden, and the parts it shows one at a time. */

import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import type { SizeCm } from '@/domain/layout/garden';
import type { Message } from '@/shared/i18n/i18n';

export type GardenSettingsOptions = {
  garden: SavedGarden;
  onSaved: (garden: SavedGarden) => void;
  onDelete: (garden: SavedGarden) => Promise<void>;
  /** The signed-in editor leaves the shared garden, after its open draft is saved. */
  onLeave: (garden: SavedGarden) => Promise<void>;
  onReload: () => Promise<void>;
  /** Saves the open draft, as before anything that reads or leaves the garden as it is stored. */
  onSaveOpenDraft: () => Promise<void>;
};

const settingsSections = ['menu', 'size', 'name', 'location', 'share', 'delete', 'leave'] as const;

/** The settings menu, or one of the settings it opens. */
export type SettingsSection = (typeof settingsSections)[number];

/** The garden's size, when the screen lets it change, and how a new size is applied. */
export type SettingsSize = {
  readonly dimensions: SizeCm;
  readonly onApply: (dimensions: SizeCm) => Message | null;
};
