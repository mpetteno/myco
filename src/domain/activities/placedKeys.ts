/*
 * The crops or the mulch materials a change puts in place, by the key of each choice: a crop with
 * its cultivar. The value of a change is the scene's own, of any shape, so what it holds is found
 * wherever it keeps it.
 */

import { cropSelectionKey } from '@/domain/layout/cropSnapshot';

/** The keys of everything `value` keeps under `name`, in the order found, each once. */
export function placedKeys(value: unknown, name: string): string[] {
  return [...new Set(held(value, name).flatMap(placedId))];
}

// Every value an area's value keeps under `name`, wherever its shape puts it.
function held(value: unknown, name: string): unknown[] {
  if (Array.isArray(value)) return value.flatMap((item) => held(item, name));
  if (typeof value !== 'object' || value === null) return [];
  return Object.entries(value).flatMap(([key, inner]) => (key === name ? [inner] : held(inner, name)));
}

// The id of a crop or a mulch material, with its cultivar.
function placedId(value: unknown): string[] {
  if (typeof value !== 'object' || value === null || !('id' in value) || typeof value.id !== 'string') return [];
  const cultivarId = 'cultivarId' in value && typeof value.cultivarId === 'string' ? value.cultivarId : undefined;
  return [cropSelectionKey({ id: value.id, cultivarId })];
}
